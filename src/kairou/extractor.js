/**
 * Extrator do Kairou: consulta a API pública de extração por GET com o ID do TMDB e monta os streams.
 *
 * A consulta envia `type`, `tmdbId` e, em série, temporada e episódio; `imdbId` entra quando o TMDB
 * o fornece. A resposta traz `sources` com a URL publicada (inclusive o proxy `/api/proxy`), o tipo
 * (`hls` ou `mp4`), `resolution`/`height`, `audioTracks` e `subtitles`. As opções `dash`, de tipo
 * desconhecido e 4K são descartadas por triagem, pois a fonte reserva o 4K a assinantes. Erros de
 * rede, JSON inválido e estrutura inesperada são lançados; HTTP 200 com `ok: true` e `sources: []`
 * é ausência reconhecida.
 */

import { FORMATTER } from '../_blocks/custom-formatter/index.mjs';
import { fetchJson } from '../_blocks/http/index.mjs';
import { LANGUAGE } from '../_blocks/language-discovery/index.mjs';
import { normalizeQuality } from '../_blocks/quality-discovery/index.mjs';
import { buildStream } from '../_blocks/stream-build/index.mjs';
import { getMediaInfo } from '../_blocks/tmdb-info/index.mjs';

const SOURCE_URL = 'https://www.kairou.space';
const EXTRACT_PATH = '/api/extract';
const FOUR_K = '4K';
const HTTP_PROTOCOLS = ['http:', 'https:'];
const STREAM_KINDS = ['hls', 'mp4'];

/**
 * Nomes legíveis das legendas por código de idioma da fonte. `pb` é o código que a fonte usa para
 * português do Brasil em parte das legendas. Código fora da tabela usa o próprio texto, para não
 * inventar um nome nem perder a legenda.
 */
const SUBTITLE_LANGUAGES = {
  pt: 'Português',
  'pt-br': 'Português (Brasil)',
  'pt-pt': 'Português (Portugal)',
  pb: 'Português (Brasil)',
  en: 'English',
  'en-us': 'English (US)',
  'en-gb': 'English (UK)',
  es: 'Español',
  'es-la': 'Español (Latinoamérica)',
  'es-es': 'Español (España)',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
  ru: 'Русский',
  ar: 'العربية',
  hi: 'हिन्दी',
  th: 'ไทย',
  id: 'Bahasa Indonesia',
  tr: 'Türkçe',
  pl: 'Polski',
  nl: 'Nederlands',
  sv: 'Svenska',
  da: 'Dansk',
  fi: 'Suomi',
  no: 'Norsk',
  cs: 'Čeština',
  hu: 'Magyar',
  ro: 'Română',
  el: 'Ελληνικά',
  he: 'עברית',
  uk: 'Українська',
  vi: 'Tiếng Việt',
};

/**
 * @typedef {import('../_blocks/tmdb-info/index.mjs').MediaInfo} MediaInfo
 * @typedef {import('../_blocks/stream-build/index.mjs').Stream} Stream
 */

/**
 * @typedef {object} StreamRequest
 * @property {string} tmdbId - ID do TMDB recebido do app.
 * @property {'movie'|'tv'} mediaType - Tipo de mídia.
 * @property {number|null} season - Temporada (1-based); null para filmes.
 * @property {number|null} episode - Episódio (1-based); null para filmes.
 */

/**
 * @typedef {object} ExtractPayload
 * @property {object[]} sources - Opções de mídia da fonte, na ordem da resposta.
 * @property {object[]} subtitles - Legendas do topo da resposta.
 */

/**
 * Valida o pedido, consulta o TMDB e a API de extração e monta os streams.
 * @param {StreamRequest} request - Valores que o app passou para `getStreams`.
 * @param {string} providerName - Nome do provedor, exibido pelo formatador em cada stream.
 * @returns {Promise<Stream[]>} Streams encontrados; vazio quando a fonte não tem o título ou só
 *   oferece opções descartadas por triagem.
 * @throws {Error} Em pedido inválido, falha de rede, JSON ou estrutura da resposta, ou quando todas
 *   as opções de mídia falham.
 */
export async function extractStreams(request, providerName) {
  validateRequest(request);

  const media = await getMediaInfo({ tmdbId: request.tmdbId, mediaType: request.mediaType });
  const payload = readPayload(
    await fetchJson(`${SOURCE_URL}${EXTRACT_PATH}?${extractQuery(request, media)}`, {
      profile: 'api',
    }),
  );
  if (payload.sources.length === 0) return [];

  const streams = [];
  const seen = new Set();
  const causes = [];
  payload.sources.forEach((option, index) => {
    const label = optionLabel(option, index);
    try {
      const stream = buildOption(option, payload, media, request, providerName);
      if (stream === null || seen.has(stream.url)) return;
      seen.add(stream.url);
      streams.push(stream);
    } catch (error) {
      causes.push(`${label}: ${error.message}`);
      console.warn(`[${providerName}] Opção ${label} descartada: ${error.message}`);
    }
  });

  if (streams.length === 0 && causes.length > 0) {
    throw new Error(`Todas as opções falharam: [${causes.join('; ')}]`);
  }
  return streams;
}

/**
 * Valida o pedido antes de qualquer requisição.
 * @param {StreamRequest} request - Valores recebidos do app.
 * @returns {void}
 * @throws {Error} Se o ID não for numérico, se o tipo não for filme nem série, ou se uma série vier
 *   sem temporada e episódio inteiros a partir de 1.
 */
function validateRequest(request) {
  if (!/^\d+$/.test(String(request.tmdbId).trim())) {
    throw new Error(`ID do TMDB inválido: "${request.tmdbId}"`);
  }
  if (request.mediaType !== 'movie' && request.mediaType !== 'tv') {
    throw new Error(`Tipo de mídia inválido: "${request.mediaType}"`);
  }
  if (request.mediaType === 'tv') {
    const { season, episode } = request;
    if (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1) {
      throw new Error(`Série sem temporada/episódio válidos: season=${season} episode=${episode} (esperados inteiros a partir de 1)`);
    }
  }
}

/**
 * Monta a query da extração com os campos que o site envia.
 * @param {StreamRequest} request - Pedido validado.
 * @param {MediaInfo} media - Dados do TMDB.
 * @returns {string} Query codificada; `imdbId` só entra quando o TMDB o fornece.
 */
function extractQuery(request, media) {
  const parts = [
    `type=${encodeURIComponent(request.mediaType)}`,
    `tmdbId=${encodeURIComponent(String(request.tmdbId).trim())}`,
  ];
  if (request.mediaType === 'tv') {
    parts.push(`season=${request.season}`, `episode=${request.episode}`);
  }
  if (media.imdbId) parts.push(`imdbId=${encodeURIComponent(media.imdbId)}`);
  return parts.join('&');
}

/**
 * Valida o envelope da resposta e separa fontes e legendas.
 * @param {*} payload - Corpo JSON devolvido pela API.
 * @returns {ExtractPayload} Fontes e legendas da resposta.
 * @throws {Error} Se a resposta não for objeto, se `ok` não for `true`, se `sources` não for lista
 *   ou se `subtitles` estiver presente fora do formato de lista.
 */
function readPayload(payload) {
  if (!isPlainObject(payload)) throw new Error('Resposta da extração não é objeto');
  if (payload.ok !== true) {
    const reason = failureReason(payload);
    throw new Error(`Extração recusada pela fonte${reason ? `: ${reason}` : ''}`);
  }
  if (!Array.isArray(payload.sources)) {
    throw new Error('Resposta da extração sem "sources" como lista');
  }
  return {
    sources: payload.sources,
    subtitles: readSubtitleList(payload.subtitles),
  };
}

/**
 * Lista de legendas do topo da resposta; ausência vale lista vazia.
 * @param {*} value - Valor recebido em `payload.subtitles`.
 * @returns {object[]} Lista de legendas.
 * @throws {Error} Se o valor informado não for lista.
 */
function readSubtitleList(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('Resposta da extração com "subtitles" fora do formato de lista');
  return value;
}

/**
 * Motivo informado pela fonte em uma resposta recusada.
 * @param {object} payload - Corpo JSON da resposta.
 * @returns {string} Texto do motivo ou string vazia.
 */
function failureReason(payload) {
  for (const key of ['error', 'message', 'reason']) {
    const value = text(payload[key]);
    if (value) return value;
  }
  return '';
}

/**
 * Monta uma opção de mídia. Opção 4K, DASH ou de tipo desconhecido retorna `null` por triagem, sem
 * contar como falha.
 * @param {*} option - Item de `sources`.
 * @param {ExtractPayload} payload - Resposta validada.
 * @param {MediaInfo} media - Dados do TMDB.
 * @param {StreamRequest} request - Pedido validado.
 * @param {string} providerName - Nome do provedor para o formatador.
 * @returns {Stream|null} Stream montado ou null quando a opção é descartada por triagem.
 * @throws {Error} Se a opção for inválida ou `buildStream` rejeitar os campos.
 */
function buildOption(option, payload, media, request, providerName) {
  if (!isPlainObject(option)) throw new Error('Opção de mídia inválida');
  if (isFourK(option)) return null;

  const type = streamType(option);
  if (type === null) return null;

  const subtitleItems = subtitleList(option, payload);
  const subtitles = readSubtitles(subtitleItems);
  const fields = {
    url: httpUrl(text(option.url) || option.proxiedUrl),
    format: formatDetails(providerName, media, request),
    language: streamLanguage(option, subtitleItems),
    type,
  };
  const quality = qualityFromOption(option);
  if (quality) fields.quality = quality;
  const provider = text(option.serverLabel) || text(option.provider);
  if (provider) fields.provider = provider;
  if (subtitles.length > 0) fields.subtitles = subtitles;

  return buildStream(fields);
}

/**
 * Texto de qualidade da fonte: `resolution` quando declara uma resolução reconhecível e, na falta
 * dela, `height` numérico. Rótulos como "Auto" e altura zero não declaram qualidade: o campo é
 * omitido e `buildStream` descobre localmente, sem descartar o stream.
 * @param {object} option - Item de `sources`.
 * @returns {string} Texto de qualidade ou string vazia.
 */
function qualityFromOption(option) {
  const resolution = text(option.resolution);
  if (resolution) {
    try {
      normalizeQuality(resolution);
      return resolution;
    } catch {
      // Rótulo sem resolução; tenta a altura numérica antes de omitir.
    }
  }
  const { height } = option;
  if (Number.isInteger(height) && height > 0) {
    try {
      return normalizeQuality(height);
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Indica se a fonte reserva a opção a assinantes (4K).
 * @param {object} option - Item de `sources`.
 * @returns {boolean} `true` para altura maior ou igual a 2160 ou resolução normalizada "4K".
 */
function isFourK(option) {
  if (Number.isInteger(option.height) && option.height >= 2160) return true;
  const resolution = text(option.resolution);
  if (!resolution) return false;
  try {
    return normalizeQuality(resolution) === FOUR_K;
  } catch {
    return false;
  }
}

/**
 * Tipo do stream informado pela fonte em `kind`. Somente `hls` e `mp4` são aproveitados; `dash` e
 * tipo desconhecido são triagem.
 * @param {object} option - Item de `sources`.
 * @returns {string|null} Tipo do stream ou null quando a opção deve ser descartada.
 */
function streamType(option) {
  const kind = text(option.kind).toLowerCase();
  return STREAM_KINDS.includes(kind) ? kind : null;
}

/**
 * Idiomas declarados nas faixas de áudio da opção.
 * @param {object} option - Item de `sources`.
 * @returns {string[]} Códigos não vazios, na ordem da fonte.
 */
function audioLanguages(option) {
  if (!Array.isArray(option.audioTracks)) return [];
  return option.audioTracks
    .map((track) => (isPlainObject(track) ? text(track.language) : ''))
    .filter(Boolean);
}

/**
 * Classifica o idioma pela dublagem e, sem áudio português, pela legenda em português.
 * @param {object} option - Item de `sources`.
 * @param {object[]} subtitles - Legendas disponíveis para a opção (próprias ou do topo).
 * @returns {string} Membro de `LANGUAGE`.
 */
function streamLanguage(option, subtitles) {
  const languages = audioLanguages(option);
  if (languages.some(isPortugueseAudio)) {
    return languages.some(isBrazilianPortugueseAudio) ? LANGUAGE.DUBBED : LANGUAGE.DUBBED_NON_PT_BR;
  }
  return offersPortugueseSubtitles(subtitles) ? LANGUAGE.SUBTITLED : LANGUAGE.NON_PT_BR;
}

/**
 * Indica se o código de áudio é português (Brasil ou Portugal).
 * @param {*} value - Código recebido em `audioTracks[].language`.
 * @returns {boolean} `true` para "pt", "pt-BR", "pt_BR" e "pt-PT".
 */
function isPortugueseAudio(value) {
  return /^pt(?:[-_ ]?(?:br|pt))?$/i.test(text(value));
}

/**
 * Indica se o código de áudio é português do Brasil ou português sem região.
 * @param {*} value - Código recebido em `audioTracks[].language`.
 * @returns {boolean} `true` para "pt", "pt-BR", "pt_BR" e "ptbr".
 */
function isBrazilianPortugueseAudio(value) {
  return /^pt(?:[-_ ]?br)?$/i.test(text(value));
}

/**
 * Legendas da própria opção ou, quando ela não publica nenhuma, as legendas do topo da resposta.
 * @param {object} option - Item de `sources`.
 * @param {ExtractPayload} payload - Resposta validada.
 * @returns {object[]} Lista de legendas brutas.
 */
function subtitleList(option, payload) {
  return Array.isArray(option.subtitles) && option.subtitles.length > 0
    ? option.subtitles
    : payload.subtitles;
}

/**
 * Indica se a lista de legendas oferece legenda em português com URL válida.
 * @param {object[]} list - Lista de legendas brutas.
 * @returns {boolean} `true` para legenda em português aproveitável.
 */
function offersPortugueseSubtitles(list) {
  return list.some((item) => {
    if (!isPlainObject(item) || !isPortugueseSubtitleLang(item.lang)) return false;
    try {
      httpUrl(subtitleUrl(item));
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * Indica se o código de idioma da legenda é português.
 * @param {*} value - Código recebido em `lang`.
 * @returns {boolean} `true` para "pt", "pt-BR", "pt_BR", "ptbr" e "pb".
 */
function isPortugueseSubtitleLang(value) {
  const code = text(value);
  return /^pt(?:[-_ ]?br)?$/i.test(code) || /^pb$/i.test(code);
}

/**
 * Resolve, normaliza e deduplica as legendas. Legenda inválida é omitida sem descartar o vídeo.
 * @param {object[]} list - Lista de legendas da resposta.
 * @returns {object[]} Legendas no formato do contrato, na ordem da lista.
 */
function readSubtitles(list) {
  const subtitles = new Map();
  for (const item of list) {
    if (!isPlainObject(item)) continue;
    let url;
    try {
      url = httpUrl(subtitleUrl(item));
    } catch {
      continue;
    }
    const language = subtitleLanguage(item.lang);
    if (!language) continue;
    const subtitle = { url, language };
    const name = text(item.label);
    if (name) subtitle.name = name;
    if (!subtitles.has(url)) subtitles.set(url, subtitle);
  }
  return [...subtitles.values()];
}

/**
 * Endereço da legenda: `trackUrl` é o campo atual do cliente da fonte; `url` fica como reserva de
 * respostas antigas.
 * @param {object} item - Item de `subtitles`.
 * @returns {string} Endereço publicado, relativo ou absoluto.
 */
function subtitleUrl(item) {
  return text(item.trackUrl) || text(item.url);
}

/**
 * Nome legível do idioma da legenda, com o código bruto como reserva.
 * @param {*} value - Código recebido em `lang`.
 * @returns {string} Nome do idioma ou string vazia quando o código está ausente.
 */
function subtitleLanguage(value) {
  const code = text(value);
  if (!code) return '';
  const key = code.toLowerCase().replace(/_/g, '-');
  return SUBTITLE_LANGUAGES[key] || code;
}

/**
 * Resolve uma URL de reprodução ou legenda, aceitando apenas HTTP(S).
 * @param {*} value - Endereço relativo ou absoluto publicado pela fonte.
 * @returns {string} URL absoluta.
 * @throws {Error} Se o endereço faltar, for inválido ou não usar HTTP(S).
 */
function httpUrl(value) {
  const raw = text(value);
  if (!raw) throw new Error('URL de mídia ausente');
  let url;
  try {
    url = new URL(raw, SOURCE_URL);
  } catch {
    throw new Error(`URL de mídia inválida: "${raw}"`);
  }
  if (!HTTP_PROTOCOLS.includes(url.protocol)) {
    throw new Error(`URL de mídia não é HTTP(S): "${raw}"`);
  }
  return url.href;
}

/**
 * Detalhes do stream para o formatador (bloco custom-formatter).
 * @param {string} providerName - Nome do provedor exibido.
 * @param {MediaInfo} media - Dados do TMDB.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {object} Valor do campo `format` de `buildStream`.
 */
function formatDetails(providerName, media, request) {
  const format = { template: FORMATTER.AUTO, addon: providerName, title: media.title };
  if (media.year !== null) format.year = media.year;
  if (request.mediaType === 'tv') {
    format.season = request.season;
    format.episode = request.episode;
  }
  return format;
}

/**
 * Rótulo da opção nas mensagens: `serverLabel` da fonte, `label` legado ou posição na lista.
 * @param {*} option - Item de `sources`.
 * @param {number} index - Posição a partir de zero.
 * @returns {string} Rótulo estável para o aviso.
 */
function optionLabel(option, index) {
  const label = isPlainObject(option) ? text(option.serverLabel) || text(option.label) : '';
  return label || String(index + 1);
}

/**
 * Texto não vazio, sem espaços nas pontas.
 * @param {*} value - Valor recebido.
 * @returns {string} Texto limpo ou string vazia.
 */
function text(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

/**
 * Indica se o valor é um objeto simples (não nulo e não array).
 * @param {*} value - Valor recebido.
 * @returns {boolean} `true` para objeto simples.
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
