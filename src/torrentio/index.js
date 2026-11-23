/**
 * Provedor Torrentio: addon público do Stremio que agrega torrents por IMDb.
 *
 * Ponto de entrada do plugin no contrato do Nuvio (getStreams). A fonte é global; a saída fica
 * restrita a português e inglês, com no máximo um stream por qualidade.
 */

import { sortByQuality } from '../_blocks/stream-build/index.mjs';
import { extractStreams, sanitizeMessage } from './extractor.js';

const PROVIDER_NAME = 'Torrentio';

/**
 * Localiza streams do título solicitado pelo app.
 *
 * @param {string} tmdbId - ID numérico do TMDB.
 * @param {'movie'|'tv'} mediaType - Tipo do conteúdo ('movie' ou 'tv').
 * @param {number|null} season - Temporada para séries (1-based); null para filmes.
 * @param {number|null} episode - Episódio para séries (1-based); null para filmes.
 * @returns {Promise<object[]>} Streams ordenados por qualidade; lista vazia em ausência ou falha.
 * @healthCheck movie 24428
 */
async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const streams = await extractStreams({ tmdbId, mediaType, season, episode }, PROVIDER_NAME);
    return sortByQuality(streams);
  } catch (error) {
    // Fronteira com o app: único ponto de captura. A falha vai para o log e o contrato exige lista vazia.
    console.error(`[${PROVIDER_NAME}] ${sanitizeMessage(error.message)}`);
    return [];
  }
}

module.exports = { getStreams };
