/**
 * Lógica de extração do provedor Vizer: player próprio consultado pelo ID do TMDB, token de fontes
 * publicado na página com sessão anônima e resolução das opções dublado/legendado até o MP4.
 *
 * O token e o cookie são gerados pela própria página e valem por uma execução; não há cache,
 * armazenamento nem log de URL de mídia, token ou cookie.
 */

import { FORMATTER } from '../_blocks/custom-formatter/index.mjs';
import { HEADER_PROFILES } from '../_blocks/http/index.mjs';
import { LANGUAGE } from '../_blocks/language-discovery/index.mjs';
import { extractScriptString } from '../_blocks/script-extract/index.mjs';
import { buildStream } from '../_blocks/stream-build/index.mjs';

const SITE_URL = 'https://vizer.courses';
const PLAYER_URL = `${SITE_URL}/player/index.php`;
const SOURCES_URL = `${SITE_URL}/player/sources.php`;
const REDIRECT_PATH = '/player/vod-redirect.php';
const SUBTITLE_LANGUAGE = 'Português';
const MEDIA_TYPES = ['movie', 'tv'];
const MP4_TYPE = /^video\/mp4\b/i;
const POSITIVE_INTEGER = /^[1-9]\d*$/;
const ABSENT_STATUS = 404;

// Opções de áudio independentes, na ordem de saída.
const AUDIO_OPTIONS = Object.freeze([
  Object.freeze({ audio: 'dub', label: 'VOD DUB', language: LANGUAGE.DUBBED }),
  Object.freeze({ audio: 'leg', label: 'VOD LEG', language: LANGUAGE.SUBTITLED }),
]);

/**
 * @typedef {object} StreamRequest
 * @property {string} tmdbId - ID do TMDB recebido do app.
 * @property {'movie'|'tv'} mediaType - Tipo de mídia.
 * @property {number|null} season - Temporada (1-based); null para filmes.
 * @property {number|null} episode - Episódio (1-based); null para filmes.
 */

/**
 * @typedef {object} AudioOption
 * @property {string} audio - Parâmetro `audio` do player (`dub` ou `leg`).
 * @property {string} label - Rótulo que a fonte publica para a opção.
 * @property {string} language - Membro do enum LANGUAGE correspondente.
 */

/**
 * @typedef {object} OptionResult
 * @property {AudioOption} option - Opção resolvida.
 * @property {import('../_blocks/stream-build/index.mjs').Stream[]} streams - Streams válidos.
 * @property {Error|null} failure - Falha que descartou a opção inteira, ou null.
 */

/**
 * Valida a entrada, resolve as duas opções de áudio em paralelo e monta os streams.
 * @param {StreamRequest} request - Valores que o app passou para `getStreams`.
 * @param {string} providerName - Nome do provedor, exibido pelo formatador em cada stream.
 * @returns {Promise<import('../_blocks/stream-build/index.mjs').Stream[]>} Streams encontrados; vazio quando a fonte não tem o título.
 * @throws {Error} Em entrada inválida, falha de rede, sessão, token, contrato ou quando nenhuma opção produz stream.
 */
export async function extractStreams(request, providerName) {
  const parsed = readRequest(request);
  const results = await Promise.all(
    AUDIO_OPTIONS.map((option) => resolveOption(option, parsed, providerName)),
  );

  const streams = [];
  const seen = new Set();
  const failures = [];
  for (const result of results) {
    if (result.failure !== null) {
      failures.push({ option: result.option, error: result.failure });
      console.warn(`[${providerName}] Opção ${result.option.audio} descartada: ${result.failure.message}`);
    }
    for (const stream of result.streams) {
      if (seen.has(stream.url)) continue;
      seen.add(stream.url);
      streams.push(stream);
    }
  }

  if (streams.length > 0) return streams;
  if (failures.length > 0) {
    const causes = failures.map(({ option, error }) => `${option.audio}: ${error.message}`).join('; ');
    throw new Error(`Todas as opções falharam: ${causes}`);
  }
  return [];
}

/**
 * Valida o pedido antes de qualquer requisição.
 * @param {StreamRequest} request - Valores que o app passou para `getStreams`.
 * @returns {StreamRequest} Pedido normalizado.
 * @throws {Error} Se o ID, o tipo ou as coordenadas do episódio forem inválidos.
 */
function readRequest(request) {
  const { tmdbId, mediaType, season, episode } = request;
  if (typeof tmdbId !== 'string' || !POSITIVE_INTEGER.test(tmdbId)) {
    throw new Error(`Entrada: ID do TMDB inválido: "${tmdbId}" (esperado número positivo)`);
  }
  if (!MEDIA_TYPES.includes(mediaType)) {
    throw new Error(`Entrada: tipo de mídia inválido: "${mediaType}" (esperado "movie" ou "tv")`);
  }
  if (mediaType === 'movie') return { tmdbId, mediaType, season: null, episode: null };
  if (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1) {
    throw new Error(`Entrada: série sem temporada/episódio válidos: season=${season} episode=${episode} (esperados inteiros a partir de 1)`);
  }
  return { tmdbId, mediaType, season, episode };
}

/**
 * Resolve uma opção de áudio em isolamento: falha de rede, sessão, token, contrato ou de todas as
 * fontes vira `failure`, sem interromper a outra opção.
 * @param {AudioOption} option - Opção de áudio.
 * @param {StreamRequest} request - Pedido validado.
 * @param {string} providerName - Nome do provedor para avisos e streams.
 * @returns {Promise<OptionResult>} Streams e falha da opção.
 */
async function resolveOption(option, request, providerName) {
  try {
    const sources = await fetchSources(option, request);
    if (sources === null) return { option, streams: [], failure: null };

    const streams = [];
    const failures = [];
    for (const source of sources) {
      try {
        const stream = await resolveSource(source, option, request, providerName);
        if (stream !== null) streams.push(stream);
      } catch (error) {
        failures.push(error);
      }
    }

    if (streams.length === 0 && failures.length > 0) {
      return { option, streams: [], failure: aggregateFailures(failures) };
    }
    for (const failure of failures) {
      console.warn(`[${providerName}] Opção ${option.audio}: fonte descartada: ${failure.message}`);
    }
    return { option, streams, failure: null };
  } catch (error) {
    return { option, streams: [], failure: error };
  }
}

/**
 * Consulta a página do player, captura token e sessão e devolve a lista de fontes da opção.
 * @param {AudioOption} option - Opção de áudio.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {Promise<object[]|null>} Fontes publicadas; null em ausência (HTTP 404 ou lista vazia).
 * @throws {Error} Em HTTP fora de 2xx, token ou cookie ausente, JSON inválido ou contrato alterado.
 */
async function fetchSources(option, request) {
  const playerUrl = buildPlayerUrl(request, option.audio);
  const response = await fetch(playerUrl, {
    redirect: 'follow',
    headers: { ...HEADER_PROFILES.page, Referer: `${SITE_URL}/` },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} na página do player`);

  const html = await response.text();
  const token = extractScriptString(html, 'sourcesToken');
  if (token === null) throw new Error('Token de fontes (sourcesToken) ausente na página do player');

  const cookie = readCookie(response);
  if (cookie === '') throw new Error('Sessão anônima ausente na página do player');

  const sourcesUrl = `${SOURCES_URL}?${new URLSearchParams({ token }).toString()}`;
  const sourcesResponse = await fetch(sourcesUrl, {
    redirect: 'follow',
    headers: { ...HEADER_PROFILES.page, Referer: playerUrl, Cookie: cookie },
  });
  if (sourcesResponse.status === ABSENT_STATUS) return null;
  if (!sourcesResponse.ok) throw new Error(`HTTP ${sourcesResponse.status} em sources.php`);

  const body = await readJson(sourcesResponse);
  if (!isPlainObject(body) || !Array.isArray(body.sources)) {
    throw new Error('Resposta de sources.php sem "sources" em array');
  }
  return body.sources.length === 0 ? null : body.sources;
}

/**
 * Monta a URL do player com o ID do TMDB, o áudio e, em série, temporada e episódio.
 * @param {StreamRequest} request - Pedido validado.
 * @param {string} audio - Áudio solicitado (`dub` ou `leg`).
 * @returns {string} URL do player.
 */
function buildPlayerUrl(request, audio) {
  const params = { id: request.tmdbId, audio };
  if (request.mediaType === 'tv') {
    params.s = String(request.season);
    params.e = String(request.episode);
  }
  return `${PLAYER_URL}?${new URLSearchParams(params).toString()}`;
}

/**
 * Lê o `Set-Cookie` da resposta sem registrar o valor.
 * @param {Response} response - Resposta da página do player.
 * @returns {string} Cabeçalho `Cookie` com os pares capturados; vazio quando não há cookie.
 */
function readCookie(response) {
  const headers = response.headers;
  if (!headers) throw new Error('Resposta sem cabeçalhos para capturar a sessão');
  if (typeof headers.getSetCookie === 'function') {
    const cookies = headers.getSetCookie();
    if (Array.isArray(cookies)) {
      return cookies
        .map((cookie) => String(cookie).split(';')[0].trim())
        .filter((cookie) => cookie !== '')
        .join('; ');
    }
  }
  const raw = typeof headers.get === 'function' ? headers.get('set-cookie') : null;
  return typeof raw === 'string' && raw.trim() !== '' ? raw.split(';')[0].trim() : '';
}

/**
 * Interpreta o corpo de `sources.php` como JSON.
 * @param {Response} response - Resposta de `sources.php`.
 * @returns {Promise<*>} Corpo interpretado.
 * @throws {Error} Se o corpo não for JSON válido.
 */
async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`JSON inválido em sources.php: ${error.message}`, { cause: error });
  }
}

/**
 * Triagem e montagem de um item de `sources`. Tipo fora de MP4 é triagem (null); item malformado
 * lança e descarta só aquela fonte.
 * @param {*} source - Item publicado em `sources`.
 * @param {AudioOption} option - Opção de áudio solicitada.
 * @param {StreamRequest} request - Pedido validado.
 * @param {string} providerName - Nome do provedor para avisos e streams.
 * @returns {Promise<import('../_blocks/stream-build/index.mjs').Stream|null>} Stream montado ou null em triagem.
 * @throws {Error} Em fonte malformada, rótulo incompatível ou redirecionamento inválido.
 */
async function resolveSource(source, option, request, providerName) {
  if (!isPlainObject(source)) throw new Error('Item de sources não é objeto');
  const type = typeof source.type === 'string' ? source.type.trim() : '';
  if (!MP4_TYPE.test(type)) return null;

  const label = typeof source.label === 'string' ? source.label.trim().toUpperCase() : '';
  if (label !== option.label) {
    throw new Error(`Rótulo "${source.label === undefined ? '' : source.label}" incompatível com o áudio ${option.audio}`);
  }

  const fileUrl = readHttpUrl(source.file, 'file da fonte');
  const mediaUrl = new URL(fileUrl).pathname === REDIRECT_PATH ? await followRedirect(fileUrl) : fileUrl;

  const fields = {
    url: mediaUrl,
    format: formatDetails(providerName, request),
    language: option.language,
    provider: providerName,
    type: 'mp4',
  };
  const subtitles = readSubtitles(source, option, providerName);
  if (subtitles !== undefined) fields.subtitles = subtitles;
  return buildStream(fields);
}

/**
 * Segue o redirecionamento do player até a URL final do MP4, sem ler o corpo.
 * @param {string} fileUrl - URL absoluta de `/player/vod-redirect.php`.
 * @returns {Promise<string>} URL final HTTP(S) do MP4.
 * @throws {Error} Se a resposta não for 200/206 ou a URL final não for HTTP(S).
 */
async function followRedirect(fileUrl) {
  const response = await fetch(fileUrl, {
    redirect: 'follow',
    headers: { ...HEADER_PROFILES.player, Range: 'bytes=0-0' },
  });
  if (response.status !== 200 && response.status !== 206) {
    throw new Error(`Redirecionamento do MP4 respondeu HTTP ${response.status}`);
  }
  return readHttpUrl(response.url, 'URL final do MP4');
}

/**
 * Lê a legenda externa opcional; URL inválida gera aviso e omite só a legenda.
 * @param {object} source - Item de `sources`.
 * @param {AudioOption} option - Opção de áudio solicitada.
 * @param {string} providerName - Nome do provedor para o aviso.
 * @returns {import('../_blocks/stream-build/index.mjs').Subtitle[]|undefined} Legendas ou undefined quando não há.
 */
function readSubtitles(source, option, providerName) {
  if (typeof source.subtitle !== 'string' || source.subtitle.trim() === '') return undefined;
  try {
    return [{ url: readHttpUrl(source.subtitle, 'legenda'), language: SUBTITLE_LANGUAGE }];
  } catch (error) {
    console.warn(`[${providerName}] Opção ${option.audio}: legenda inválida ignorada: ${error.message}`);
    return undefined;
  }
}

/**
 * Detalhes do stream para o formatador, sem título, ano ou nome de arquivo.
 * @param {string} providerName - Nome do provedor exibido.
 * @param {StreamRequest} request - Pedido validado.
 * @returns {object} Valor do campo `format` de `buildStream`.
 */
function formatDetails(providerName, request) {
  const format = { template: FORMATTER.AUTO, addon: providerName };
  if (request.mediaType === 'tv') {
    format.season = request.season;
    format.episode = request.episode;
  }
  return format;
}

/**
 * Resolve um valor relativo ou absoluto e exige HTTP(S), sem expor a URL na mensagem de erro.
 * @param {*} value - Valor recebido da fonte.
 * @param {string} description - O que o valor representa, para a mensagem.
 * @returns {string} URL absoluta HTTP(S).
 * @throws {Error} Se o valor for vazio, inválido ou fora de HTTP(S).
 */
function readHttpUrl(value, description) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${description} ausente`);
  }
  let url;
  try {
    url = new URL(value.trim(), SITE_URL);
  } catch (error) {
    throw new Error(`${description} não é URL válida`, { cause: error });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${description} não é HTTP(S)`);
  }
  return url.href;
}

/**
 * Junta as falhas das fontes de uma opção em um único erro.
 * @param {Error[]} failures - Falhas coletadas.
 * @returns {Error} Erro com todas as causas.
 */
function aggregateFailures(failures) {
  if (failures.length === 1) return failures[0];
  return new Error(`Nenhuma fonte produziu stream: ${failures.map((error) => error.message).join('; ')}`);
}

/**
 * Indica se o valor é um objeto simples (não nulo e não array).
 * @param {*} value - Valor recebido.
 * @returns {boolean}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
