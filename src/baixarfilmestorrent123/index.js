/** Provedor Baixar Filmes Via-Torrent: fronteira do contrato do Nuvio para filmes em magnet. */
import { sortByQuality } from '../_blocks/stream-build/index.mjs';
import { getMediaInfo } from '../_blocks/tmdb-info/index.mjs';
import { extractStreams } from './extractor.js';

const PROVIDER_NAME = 'Baixar Filmes Via-Torrent';

/**
 * Localiza streams do filme solicitado pelo app.
 * @param {string} tmdbId - ID numérico do TMDB.
 * @param {'movie'|'tv'} mediaType - Tipo do conteúdo.
 * @param {number|null} season - Temporada, ignorada em filmes.
 * @param {number|null} episode - Episódio, ignorado em filmes.
 * @returns {Promise<object[]>} Streams ordenados; vazio em ausência ou falha.
 * @healthCheck movie 188927
 */
async function getStreams(tmdbId, mediaType, season, episode) {
  // A fonte só é verificada para filme: pedido de série é ausência sem rede.
  if (mediaType !== 'movie') return [];
  try {
    validate({ tmdbId, mediaType, season, episode });
    const media = await getMediaInfo({ tmdbId: String(tmdbId).trim(), mediaType });
    const streams = await extractStreams(media, PROVIDER_NAME);
    return sortByQuality(streams);
  } catch (error) {
    console.error(`[${PROVIDER_NAME}] ${error.message}`);
    return [];
  }
}

/**
 * Valida o pedido recebido do app antes de qualquer acesso à rede.
 * @param {{ tmdbId: string, mediaType: 'movie'|'tv', season: number|null, episode: number|null }} request
 * @returns {void}
 */
function validate(request) {
  if (!/^\d+$/.test(String(request.tmdbId).trim())) {
    throw new Error('ID do TMDB inválido');
  }
}

module.exports = { getStreams };
