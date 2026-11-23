/**
 * Extração do Torrentio: consulta do addon público por IMDb e montagem dos streams P2P.
 *
 * O addon devolve `streams[]` sem URL: cada item traz o hash do torrent, o índice do arquivo do
 * episódio, o nome do arquivo, os trackers de `sources` e um `title` multilinha com release,
 * arquivo, seeders/tamanho/tracker e idiomas. O provedor monta o magnet (filme) ou
 * `torrent://<hash>/<índice>` (série), classifica o idioma localmente e mantém no máximo um stream
 * por qualidade, com português antes de inglês. Sem debrid, conta, chave fixa ou timeout próprio.
 */

import { FORMATTER } from '../_blocks/custom-formatter/index.mjs';
import { fetchJson } from '../_blocks/http/index.mjs';
import { LANGUAGE, languageFromTexts, UNKNOWN_LANGUAGE } from '../_blocks/language-discovery/index.mjs';
import { discoverQuality, UNKNOWN_QUALITY } from '../_blocks/quality-discovery/index.mjs';
import { normalizeText } from '../_blocks/slugify/index.mjs';
import { buildStream, buildTorrentFileUrl } from '../_blocks/stream-build/index.mjs';
import { getMediaInfo } from '../_blocks/tmdb-info/index.mjs';
import { episodeTarget, isCollectionTitle, readMagnet } from '../_blocks/torrent-release/index.mjs';

const SOURCE_URL = 'https://torrentio.strem.fun';
const QUERY_CONFIG = 'limit=500|sort=seeders';
const MAX_CANDIDATES = 500;
const HEX_HASH = /^[0-9a-f]{40}$/i;
const VIDEO_EXTENSION = /\.(?:mkv|mp4|avi|mov|m4v|webm|ts)$/i;
const SEEDERS_MARK = /👤\uFE0F?\s*(\d+)/;
const SIZE_MARK = /💾\uFE0F?\s*([\d.,]+)\s*([KMGT]B)/i;
const TRACKER_MARK = /⚙\uFE0F?\s*([^\n]+)/;
const DUAL_AUDIO = /\b(?:dual|multi|tri)\s+audios?\b/g;
const BRAZIL_FLAG = '🇧🇷';
const PORTUGAL_FLAG = '🇵🇹';
const ENGLISH_FLAG = '🇬🇧';
const REGIONAL_FIRST = 0x1F1E6;
const REGIONAL_LAST = 0x1F1FF;
const PORTUGUESE_LANGUAGES = new Set([
  LANGUAGE.DUBBED,
  LANGUAGE.DUBBED_NON_PT_BR,
  LANGUAGE.SUBTITLED,
  LANGUAGE.SUBTITLED_NON_PT_BR,
]);
const SIZE_FACTORS = Object.freeze({
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
});
const QUALITY_HEIGHTS = Object.freeze({ CAM: 0, [UNKNOWN_QUALITY]: -1 });

/**
 * @typedef {object} StreamRequest
 * @property {string} tmdbId - ID do TMDB recebido do app.
 * @property {'movie'|'tv'} mediaType - Tipo de mídia.
 * @property {number|null} season - Temporada (1-based); null para filmes.
 * @property {number|null} episode - Episódio (1-based); null para filmes.
 */

/**
 * @typedef {object} Candidate
 * @property {string} hash - Hash hexadecimal de 40 caracteres, em minúsculas.
 * @property {number|null} fileIdx - Índice do arquivo do episódio em série; null em filme.
 * @property {string} release - Primeira linha do `title`.
 * @property {string|null} filename - Nome do arquivo informado pela fonte.
 * @property {string[]} trackers - Trackers `tracker:` de `sources`, sem repetição.
 * @property {string|null} provider - Tracker exibido no `title`.
 * @property {number|null} seeders - Seeders informados no `title`.
 * @property {string|null} size - Tamanho em texto, ex.: "2.5 GB".
 * @property {string} quality - Qualidade normalizada.
 * @property {'pt'|'en'|'other'|'unknown'} group - Grupo interno usado na seleção.
 * @property {string} language - Membro do enum LANGUAGE.
 */

/**
 * Localiza o título no Torrentio e monta os streams aceitos.
 *
 * @param {StreamRequest} request - Valores que o app passou para `getStreams`.
 * @param {string} providerName - Nome do provedor, exibido pelo formatador em cada stream.
 * @returns {Promise<object[]>} Streams selecionados; lista vazia em ausência ou triagem total.
 * @throws {Error} Em falha de entrada, TMDB, rede, JSON ou contrato da fonte, ou quando nenhum
 *   item produz stream e ao menos um item falhou.
 */
export async function extractStreams(request, providerName) {
  const parsed = validateRequest(request);
  const media = await getMediaInfo({ tmdbId: parsed.tmdbId, mediaType: parsed.mediaType });
  const imdbId = readImdb(media.imdbId);
  if (imdbId === null) return [];

  const data = await fetchJson(sourceUrl(imdbId, parsed), { profile: 'api' });
  if (!isPlainObject(data) || !Array.isArray(data.streams)) {
    throw new Error('Resposta do Torrentio fora do contrato: streams ausente ou fora de array');
  }
  if (data.streams.length === 0) return [];

  const candidates = [];
  const failures = [];
  for (const [index, item] of data.streams.slice(0, MAX_CANDIDATES).entries()) {
    const label = itemLabel(item, index);
    try {
      const result = readItem(item, parsed);
      if (result.triage) {
        console.log(`[${providerName}] Opção ${label} descartada por triagem: ${result.triage}`);
        continue;
      }
      candidates.push(result.candidate);
    } catch (error) {
      failures.push(`${label}: ${error.message}`);
      console.warn(`[${providerName}] Opção ${label} descartada: ${sanitizeMessage(error.message)}`);
    }
  }

  const selected = selectByQuality(mergeCandidates(candidates));
  if (selected.length === 0 && failures.length > 0) {
    throw new Error(`Todas as opções falharam: [${failures.join('; ')}]`);
  }
  return selected.map((candidate) => buildCandidateStream(candidate, media, parsed, providerName));
}

/**
 * Remove da mensagem a chave do TMDB, o link magnet completo e a query de URLs.
 *
 * @param {string} message - Mensagem bruta de erro.
 * @returns {string} Mensagem pronta para o log.
 */
export function sanitizeMessage(message) {
  let clean = String(message || '');
  const apiKey = typeof globalThis.TMDB_API_KEY === 'string' ? globalThis.TMDB_API_KEY.trim() : '';
  if (apiKey !== '') clean = clean.split(apiKey).join('[REDACTED]');
  clean = clean.replace(/magnet:\?[^\s"'\]]+/gi, 'magnet:?[REDACTED]');
  clean = clean.replace(/(https?:\/\/[^\s?"'\]]+)\?[^\s"'\]]+/gi, '$1');
  return clean;
}

/**
 * Valida os parâmetros recebidos do app antes de qualquer requisição.
 *
 * @param {StreamRequest} request - Dados da requisição.
 * @returns {StreamRequest & { season: number|null, episode: number|null }} Pedido normalizado.
 * @throws {Error} Se o ID, o tipo ou as coordenadas da série forem inválidos.
 */
function validateRequest(request) {
  if (!isPlainObject(request)) throw new Error('Pedido inválido');
  const tmdbId = request.tmdbId === undefined || request.tmdbId === null ? '' : String(request.tmdbId).trim();
  if (!/^\d+$/.test(tmdbId) || Number(tmdbId) <= 0) throw new Error('ID do TMDB inválido');
  if (request.mediaType !== 'movie' && request.mediaType !== 'tv') throw new Error('Tipo de mídia inválido');
  if (request.mediaType === 'tv') {
    if (!Number.isInteger(request.season) || request.season <= 0) throw new Error('Temporada inválida');
    if (!Number.isInteger(request.episode) || request.episode <= 0) throw new Error('Episódio inválido');
    return { tmdbId, mediaType: 'tv', season: request.season, episode: request.episode };
  }
  return { tmdbId, mediaType: 'movie', season: null, episode: null };
}

/**
 * Lê o IMDb devolvido pelo TMDB sem confundir ausência com identificador inválido.
 *
 * @param {string|null} value - Valor de `media.imdbId`.
 * @returns {string|null} IMDb `tt<dígitos>` ou null quando o TMDB não tem o dado.
 * @throws {Error} Se o valor existir fora do formato do IMDb.
 */
function readImdb(value) {
  if (value === null || value === undefined) return null;
  const imdb = typeof value === 'string' ? value.trim() : '';
  if (!/^tt\d+$/.test(imdb)) throw new Error(`IMDb inválido no TMDB: "${value}"`);
  return imdb;
}

/**
 * Monta a URL pública do addon com a configuração observada.
 *
 * @param {string} imdbId - IMDb do título.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {string} URL da rota de filme ou de série.
 */
function sourceUrl(imdbId, request) {
  const route = request.mediaType === 'movie'
    ? `movie/${imdbId}`
    : `series/${imdbId}:${request.season}:${request.episode}`;
  return `${SOURCE_URL}/${QUERY_CONFIG}/stream/${route}.json`;
}

/**
 * Lê um item de `streams[]` e separa release, arquivo, metadados e idioma.
 *
 * @param {object} item - Item bruto da fonte.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {{ candidate: Candidate }|{ triage: string }} Candidato ou motivo de triagem.
 * @throws {Error} Se o item for malformado para o pedido.
 */
function readItem(item, request) {
  if (!isPlainObject(item)) throw new Error('item não é objeto');
  const hash = readHash(item.infoHash);
  const title = readOptionalText(item.title, 'title');
  const name = readOptionalText(item.name, 'name');
  const lines = title.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
  const release = lines.length > 0 ? lines[0] : '';
  const hintFilename = readHintFilename(item.behaviorHints);
  const lineFilename = lines.find((line, index) => index > 0 && VIDEO_EXTENSION.test(line)) || null;
  const filename = hintFilename || lineFilename;

  if (request.mediaType === 'tv') {
    if (hintFilename === null) throw new Error('behaviorHints.filename ausente: episódio sem confirmação');
    confirmEpisode(hintFilename, request);
  } else if (isCollectionTitle(release || filename || '')) {
    return { triage: 'coleção de filmes' };
  }

  return {
    candidate: {
      hash,
      fileIdx: request.mediaType === 'tv' ? readFileIndex(item.fileIdx) : null,
      release,
      filename,
      trackers: readTrackers(item.sources),
      provider: readProvider(title),
      seeders: readSeeders(title),
      size: readSize(title),
      quality: discoverQuality([release, filename, title, name]),
      ...classifyLanguage([release, filename, title, name]),
    },
  };
}

/**
 * Valida o hash do torrent no formato hexadecimal de 40 caracteres.
 *
 * @param {*} value - Valor de `infoHash`.
 * @returns {string} Hash em minúsculas.
 * @throws {Error} Se o hash não for hexadecimal de 40 caracteres.
 */
function readHash(value) {
  const hash = typeof value === 'string' ? value.trim() : '';
  if (!HEX_HASH.test(hash)) throw new Error(`infoHash inválido: "${value}" (esperado hexadecimal de 40 caracteres)`);
  return hash.toLowerCase();
}

/**
 * Lê um texto opcional do item; ausência vira string vazia.
 *
 * @param {*} value - Valor recebido.
 * @param {string} label - Nome do campo nas mensagens de erro.
 * @returns {string} Texto sem espaços nas pontas.
 * @throws {Error} Se o valor existir fora de texto.
 */
function readOptionalText(value, label) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new Error(`${label} deve ser texto`);
  return value.trim();
}

/**
 * Lê `behaviorHints.filename`, campo que confirma o arquivo do episódio.
 *
 * @param {*} value - Valor de `behaviorHints`.
 * @returns {string|null} Nome do arquivo ou null quando ausente.
 * @throws {Error} Se o objeto ou o nome existirem em formato inválido.
 */
function readHintFilename(value) {
  if (value === undefined || value === null) return null;
  if (!isPlainObject(value)) throw new Error('behaviorHints deve ser objeto');
  const filename = value.filename;
  if (filename === undefined || filename === null) return null;
  if (typeof filename !== 'string' || filename.trim() === '') {
    throw new Error('behaviorHints.filename deve ser texto não vazio');
  }
  return filename.trim();
}

/**
 * Confirma a temporada e o episódio pedidos no nome do arquivo do episódio.
 *
 * @param {string} filename - Nome do arquivo informado pela fonte.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {void}
 * @throws {Error} Se o nome não confirmar as coordenadas pedidas.
 */
function confirmEpisode(filename, request) {
  let target;
  try {
    target = episodeTarget(filename);
  } catch (error) {
    throw new Error(`nome de arquivo inválido: ${error.message}`, { cause: error });
  }
  if (target === null) throw new Error(`nome de arquivo sem temporada e episódio: "${filename}"`);
  if (target.season !== undefined && target.season !== request.season) {
    throw new Error(`temporada ${target.season} do arquivo diverge da temporada ${request.season} pedida`);
  }
  if (!target.episodes.includes(request.episode)) {
    throw new Error(`episódio ${request.episode} ausente no arquivo "${filename}"`);
  }
}

/**
 * Lê o índice do arquivo do episódio publicado pela fonte.
 *
 * @param {*} value - Valor de `fileIdx`.
 * @returns {number} Índice inteiro maior ou igual a zero.
 * @throws {Error} Se o índice faltar ou estiver fora do formato.
 */
function readFileIndex(value) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`fileIdx ausente ou inválido: "${value}" (esperado inteiro maior ou igual a zero)`);
  }
  return value;
}

/**
 * Lê os trackers de `sources`, ignorando `dht:` e repetições.
 *
 * @param {*} value - Valor de `sources`.
 * @returns {string[]} Trackers na ordem da fonte.
 * @throws {Error} Se `sources` não for lista de textos ou trouxer tracker vazio.
 */
function readTrackers(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('sources deve ser lista');
  const trackers = [];
  for (const source of value) {
    if (typeof source !== 'string') throw new Error('sources deve conter textos');
    if (!source.startsWith('tracker:')) continue;
    const tracker = source.slice('tracker:'.length).trim();
    if (tracker === '') throw new Error('sources trouxe tracker vazio');
    if (!trackers.includes(tracker)) trackers.push(tracker);
  }
  return trackers;
}

/**
 * Lê os seeders da linha de metadados do `title`.
 *
 * @param {string} title - `title` completo do item.
 * @returns {number|null} Seeders ou null quando o marcador não existe.
 */
function readSeeders(title) {
  const match = SEEDERS_MARK.exec(title);
  return match === null ? null : Number(match[1]);
}

/**
 * Lê e normaliza o tamanho da linha de metadados do `title`.
 *
 * @param {string} title - `title` completo do item.
 * @returns {string|null} Tamanho como "2.5 GB" ou null quando ausente ou inválido.
 */
function readSize(title) {
  const match = SIZE_MARK.exec(title);
  if (match === null) return null;
  const number = match[1].replace(',', '.');
  const value = Number(number);
  if (!Number.isFinite(value) || value <= 0) return null;
  return `${number} ${match[2].toUpperCase()}`;
}

/**
 * Lê o tracker exibido na linha de metadados do `title`.
 *
 * @param {string} title - `title` completo do item.
 * @returns {string|null} Tracker ou null quando o marcador não existe.
 */
function readProvider(title) {
  const match = TRACKER_MARK.exec(title);
  if (match === null) return null;
  const provider = match[1].trim();
  return provider === '' ? null : provider;
}

/**
 * Classifica o idioma do item em um dos quatro grupos internos.
 *
 * A convenção PT-BR de `Dual`/`Multi`/`Tri Áudio` é removida antes de consultar o bloco de idioma,
 * porque o acervo é global. Português explícito ou flag PT vence; inglês sem português forma o grupo
 * `en`; outro idioma ou áudio múltiplo sem português forma `other`; sem evidência, `unknown`.
 *
 * @param {(string|null|undefined)[]} texts - Textos já obtidos do item.
 * @returns {{ group: 'pt'|'en'|'other'|'unknown', language: string }} Grupo e rótulo do enum.
 */
function classifyLanguage(texts) {
  const raw = texts.filter((text) => typeof text === 'string' && text.trim() !== '');
  const normalized = raw.map((text) => normalizeText(text));
  const rawJoined = raw.join(' ');
  const joined = normalized.join(' ');
  const flags = readFlags(rawJoined);
  const hasBrazilFlag = flags.includes(BRAZIL_FLAG);
  const hasPortugalFlag = flags.includes(PORTUGAL_FLAG);
  const hasEnglishFlag = flags.includes(ENGLISH_FLAG);
  const hasOtherFlag = flags.some((flag) => flag !== BRAZIL_FLAG && flag !== PORTUGAL_FLAG && flag !== ENGLISH_FLAG);
  const hasBrazil = hasBrazilFlag || /\b(?:ptbr|pt br|pob|brasil|brazil|brazilian|brasileiro|brasileira)\b/.test(joined);
  const hasPortugal = hasPortugalFlag || /\b(?:ptpt|pt pt|portugal|european|europeu|europeia)\b/.test(joined);
  const hasEnglish = hasEnglishFlag || /\b(?:english|ingles|eng)\b/.test(joined);
  const hasDual = /\b(?:dual|multi|tri)\s+audios?\b/.test(joined);
  const hasDub = /\b(?:dublado|dublada|dublagem|nacional|dubbed)\b/.test(joined);
  const hasSub = /\b(?:legendado|legendada|legenda|legendas|subtitled|subbed)\b/.test(joined);
  const hasPortugueseWord = /\b(?:portugues|portuguese)\b/.test(joined);
  const stripped = normalized.map((text) => text.replace(DUAL_AUDIO, ' ').trim());
  const base = languageFromTexts(stripped);

  if (PORTUGUESE_LANGUAGES.has(base)) {
    return { group: 'pt', language: adjustPortuguese(base, hasBrazil, hasPortugal) };
  }
  if (hasPortugal) return { group: 'pt', language: LANGUAGE.DUBBED_NON_PT_BR };
  if (hasBrazil) return { group: 'pt', language: LANGUAGE.DUBBED };
  if (hasPortugueseWord) return { group: 'pt', language: LANGUAGE.DUBBED_NON_PT_BR };
  if (hasDub) return { group: 'pt', language: LANGUAGE.DUBBED };
  if (hasSub) return { group: 'pt', language: LANGUAGE.SUBTITLED };
  if (base === LANGUAGE.NON_PT_BR) {
    return hasEnglish
      ? { group: 'en', language: LANGUAGE.NON_PT_BR }
      : { group: 'other', language: LANGUAGE.NON_PT_BR };
  }
  if (hasEnglish) return { group: 'en', language: LANGUAGE.NON_PT_BR };
  if (hasDual || hasOtherFlag) return { group: 'other', language: LANGUAGE.NON_PT_BR };
  return { group: 'unknown', language: UNKNOWN_LANGUAGE };
}

/**
 * Ajusta o rótulo PT à região comprovada: Portugal prevalece e Brasil remove o sufixo de ressalva.
 *
 * @param {string} language - Membro PT do enum.
 * @param {boolean} hasBrazil - Se o texto comprova região brasileira.
 * @param {boolean} hasPortugal - Se o texto comprova Portugal.
 * @returns {string} Membro PT ajustado.
 */
function adjustPortuguese(language, hasBrazil, hasPortugal) {
  if (hasPortugal) {
    if (language === LANGUAGE.DUBBED) return LANGUAGE.DUBBED_NON_PT_BR;
    if (language === LANGUAGE.SUBTITLED) return LANGUAGE.SUBTITLED_NON_PT_BR;
    return language;
  }
  if (hasBrazil) {
    if (language === LANGUAGE.DUBBED_NON_PT_BR) return LANGUAGE.DUBBED;
    if (language === LANGUAGE.SUBTITLED_NON_PT_BR) return LANGUAGE.SUBTITLED;
  }
  return language;
}

/**
 * Lê as bandeiras de países de um texto, inclusive pares fora do BMP.
 *
 * @param {string} text - Texto bruto.
 * @returns {string[]} Bandeiras na ordem em que aparecem.
 */
function readFlags(text) {
  const flags = [];
  for (let index = 0; index < text.length - 1; index += 1) {
    const first = text.codePointAt(index);
    if (first < REGIONAL_FIRST || first > REGIONAL_LAST) continue;
    const second = text.codePointAt(index + 2);
    if (second < REGIONAL_FIRST || second > REGIONAL_LAST) continue;
    flags.push(text.slice(index, index + 4));
    index += 3;
  }
  return flags;
}

/**
 * Mescla duplicatas por hash (filme) ou hash e índice (série).
 *
 * A união dos trackers entra no candidato mantido. Entre as ocorrências, fica a de mais seeders e,
 * no empate, a de melhor qualidade; empate completo preserva a primeira.
 *
 * @param {Candidate[]} candidates - Candidatos válidos na ordem da fonte.
 * @returns {Candidate[]} Candidatos sem duplicatas.
 */
function mergeCandidates(candidates) {
  const merged = new Map();
  for (const candidate of candidates) {
    const key = candidate.fileIdx === null ? candidate.hash : `${candidate.hash}/${candidate.fileIdx}`;
    const existing = merged.get(key);
    if (existing === undefined) {
      merged.set(key, candidate);
      continue;
    }
    const best = betterCandidate(candidate, existing) ? candidate : existing;
    const trackers = [...existing.trackers];
    for (const tracker of candidate.trackers) {
      if (!trackers.includes(tracker)) trackers.push(tracker);
    }
    merged.set(key, { ...best, trackers });
  }
  return [...merged.values()];
}

/**
 * Compara dois candidatos para a mesclagem: mais seeders e, no empate, melhor qualidade.
 *
 * @param {Candidate} candidate - Candidato desafiante.
 * @param {Candidate} current - Candidato mantido até agora.
 * @returns {boolean} `true` quando o desafiante deve substituir o atual.
 */
function betterCandidate(candidate, current) {
  const candidateSeeders = candidate.seeders === null ? -1 : candidate.seeders;
  const currentSeeders = current.seeders === null ? -1 : current.seeders;
  if (candidateSeeders !== currentSeeders) return candidateSeeders > currentSeeders;
  return qualityRank(candidate.quality) > qualityRank(current.quality);
}

/**
 * Mantém no máximo um candidato por qualidade, com português antes de inglês.
 *
 * @param {Candidate[]} candidates - Candidatos mesclados.
 * @returns {Candidate[]} Um candidato por qualidade, na ordem de primeira aparição.
 */
function selectByQuality(candidates) {
  const groups = new Map();
  for (const candidate of candidates) {
    if (candidate.group !== 'pt' && candidate.group !== 'en') continue;
    const bucket = groups.get(candidate.quality);
    if (bucket === undefined) {
      groups.set(candidate.quality, [candidate]);
    } else {
      bucket.push(candidate);
    }
  }
  const selected = [];
  for (const bucket of groups.values()) {
    const portuguese = bucket.filter((candidate) => candidate.group === 'pt');
    const pool = portuguese.length > 0 ? portuguese : bucket;
    let best = pool[0];
    for (const candidate of pool.slice(1)) {
      if (bestCandidate(candidate, best)) best = candidate;
    }
    selected.push(best);
  }
  return selected;
}

/**
 * Compara dois candidatos da mesma qualidade para a seleção: mais seeders vence.
 *
 * @param {Candidate} candidate - Candidato desafiante.
 * @param {Candidate} current - Candidato mantido até agora.
 * @returns {boolean} `true` quando o desafiante tem mais seeders.
 */
function bestCandidate(candidate, current) {
  const candidateSeeders = candidate.seeders === null ? -1 : candidate.seeders;
  const currentSeeders = current.seeders === null ? -1 : current.seeders;
  return candidateSeeders > currentSeeders;
}

/**
 * Monta o stream final de um candidato selecionado.
 *
 * @param {Candidate} candidate - Candidato selecionado.
 * @param {object} media - Dados do TMDB.
 * @param {StreamRequest} request - Pedido validado.
 * @param {string} providerName - Nome exibido como `addon`.
 * @returns {object} Stream validado por `buildStream`.
 */
function buildCandidateStream(candidate, media, request, providerName) {
  const format = {
    template: FORMATTER.AUTO,
    addon: providerName,
    title: media.title,
  };
  if (media.year !== null && media.year !== undefined) format.year = media.year;
  if (request.mediaType === 'tv') {
    format.season = request.season;
    format.episode = request.episode;
    if (candidate.release !== '') format.folderName = candidate.release;
    if (candidate.size !== null) format.folderSize = candidate.size;
  }
  if (candidate.filename !== null) {
    format.filename = candidate.filename;
  } else if (candidate.release !== '') {
    format.filename = candidate.release;
  }
  if (candidate.provider !== null) format.source = candidate.provider;
  const encode = readEncode(candidate.release);
  if (encode !== null) format.encode = encode;
  const visualTags = readVisualTags(candidate.release);
  if (visualTags.length > 0) format.visualTags = visualTags;
  const releaseGroup = readReleaseGroup(candidate.release);
  if (releaseGroup !== null) format.releaseGroup = releaseGroup;

  const fields = {
    url: request.mediaType === 'tv' ? buildTorrentFileUrl(candidate.hash, candidate.fileIdx) : buildMagnet(candidate),
    format,
    quality: candidate.quality,
    language: candidate.language,
    type: request.mediaType === 'tv' ? 'torrent' : 'magnet',
    infoHash: candidate.hash,
  };
  if (candidate.provider !== null) fields.provider = candidate.provider;
  if (candidate.seeders !== null) fields.seeders = candidate.seeders;
  if (candidate.size !== null) fields.size = candidate.size;
  return buildStream(fields);
}

/**
 * Monta o magnet do filme com hash, release, tamanho e trackers, acrescentando reservas se preciso.
 *
 * @param {Candidate} candidate - Candidato de filme.
 * @returns {string} Magnet normalizado por `readMagnet`.
 */
function buildMagnet(candidate) {
  const params = [`xt=urn:btih:${candidate.hash}`];
  const name = candidate.release || candidate.filename || '';
  if (name !== '') params.push(`dn=${encodeURIComponent(name)}`);
  const bytes = sizeToBytes(candidate.size);
  if (bytes !== null) params.push(`xl=${bytes}`);
  for (const tracker of candidate.trackers) params.push(`tr=${encodeURIComponent(tracker)}`);
  return readMagnet(`magnet:?${params.join('&')}`, { addFallbackTrackers: true }).href;
}

/**
 * Converte o tamanho em texto para bytes, usado no `xl` do magnet.
 *
 * @param {string|null} size - Tamanho como "2.5 GB".
 * @returns {number|null} Bytes inteiros ou null quando o texto não é parseável.
 */
function sizeToBytes(size) {
  if (size === null) return null;
  const match = /^([\d.]+)\s*(B|KB|MB|GB|TB)$/i.exec(size);
  if (match === null) return null;
  const value = Number(match[1]);
  const factor = SIZE_FACTORS[match[2].toUpperCase()];
  if (!Number.isFinite(value) || value <= 0 || factor === undefined) return null;
  return Math.floor(value * factor);
}

/**
 * Lê o codec de vídeo observado na release.
 *
 * @param {string} release - Primeira linha do `title`.
 * @returns {string|null} "HEVC", "x264", "AV1" ou null.
 */
function readEncode(release) {
  const text = normalizeText(release);
  if (/\b(?:hevc|h265|x265)\b/.test(text)) return 'HEVC';
  if (/\b(?:avc|x264)\b/.test(text)) return 'x264';
  if (/\bav1\b/.test(text)) return 'AV1';
  return null;
}

/**
 * Lê as tags visuais HDR/DV observadas na release, sem repetição.
 *
 * @param {string} release - Primeira linha do `title`.
 * @returns {string[]} Tags na ordem em que aparecem.
 */
function readVisualTags(release) {
  const text = normalizeText(release);
  const tags = [];
  if (/\b(?:dv|dolby vision)\b/.test(text)) tags.push('DV');
  if (/\bhdr10\+\b/.test(text)) tags.push('HDR10+');
  else if (/\bhdr10\b/.test(text)) tags.push('HDR10');
  else if (/\bhdr\b/.test(text)) tags.push('HDR');
  return tags;
}

/**
 * Lê o grupo da release a partir do primeiro bracket que não descreve qualidade, codec ou áudio.
 *
 * @param {string} release - Primeira linha do `title`.
 * @returns {string|null} Grupo ou null quando não há bracket útil.
 */
function readReleaseGroup(release) {
  for (const match of release.matchAll(/\[([^\]]+)\]/g)) {
    const value = match[1].trim();
    if (value === '' || isDescriptiveBracket(value)) continue;
    return value;
  }
  return null;
}

/**
 * Indica se o conteúdo do bracket é qualidade, codec, áudio, idioma ou metadado técnico.
 *
 * @param {string} value - Conteúdo do bracket.
 * @returns {boolean} `true` quando o bracket não serve como grupo.
 */
function isDescriptiveBracket(value) {
  const text = normalizeText(value);
  return /\b(?:4k|8k|uhd|hdr|hdr10|dv|dolby|vision|hevc|h265|x265|avc|x264|av1|aac|ac3|ddp?|dts|truehd|atmos|remux|bluray|web|webrip|webdl|hdrip|brrip|dvdrip|cam|ts|dublado|legendado|dual|multi|tri|audio|sub|subs|legenda|legendas)\b/.test(text);
}

/**
 * Posição da qualidade na comparação de mesclagem.
 *
 * @param {string} quality - Qualidade normalizada.
 * @returns {number} Altura em pixels, 0 para CAM e -1 para desconhecida.
 */
function qualityRank(quality) {
  if (QUALITY_HEIGHTS[quality] !== undefined) return QUALITY_HEIGHTS[quality];
  const match = /^(\d{3,4})p$/.exec(quality);
  return match === null ? -1 : Number(match[1]);
}

/**
 * Rótulo curto e não sensível de um item para os logs.
 *
 * @param {*} item - Item bruto da fonte.
 * @param {number} index - Posição do item na resposta.
 * @returns {string} Rótulo com o início do hash ou a posição.
 */
function itemLabel(item, index) {
  const hash = isPlainObject(item) && typeof item.infoHash === 'string' ? item.infoHash.trim() : '';
  return HEX_HASH.test(hash) ? `magnet ${hash.slice(0, 8).toLowerCase()}` : `item ${index + 1}`;
}

/**
 * Indica se o valor é um objeto simples (não nulo e não array).
 *
 * @param {*} value - Valor recebido.
 * @returns {boolean}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
