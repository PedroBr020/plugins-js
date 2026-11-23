/**
 * Ponto de entrada do provedor (modelo).
 * Copie esta pasta para src/<id>/, ajuste PROVIDER_NAME e adapte src/<id>/extractor.js à fonte.
 * Pastas iniciadas por "_" não são empacotadas pelo build.
 */

import { sortByQuality } from '../_blocks/stream-build/index.mjs';
import { extractStreams } from './extractor.js';

// SUBSTITUA: nome da fonte, usado nos logs e como `addon` do formatador em cada stream.
const PROVIDER_NAME = 'Template';

/**
 * Função chamada pelo Nuvio.
 *
 * Opcional: depois de confirmar um caso online no pacote prism/all/all/all, declare uma única tag
 * `@healthCheck movie <tmdbId>` ou `@healthCheck tv <tmdbId> <temporada> <episódio>` neste JSDoc.
 * O monitor de saúde lê somente a tag anexada a getStreams; sem confirmação online, não anote.
 *
 * @param {string} tmdbId - ID do TMDB (ex.: "550").
 * @param {'movie'|'tv'} mediaType - Tipo de mídia.
 * @param {number|null} season - Temporada (1-based); null para filmes.
 * @param {number|null} episode - Episódio (1-based); null para filmes.
 * @returns {Promise<Array<object>>} Streams da maior para a menor qualidade; vazia quando a fonte não tem o título ou em falha.
 */
async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const streams = await extractStreams({ tmdbId, mediaType, season, episode }, PROVIDER_NAME);
    return sortByQuality(streams);
  } catch (error) {
    // Fronteira com o app: único ponto de captura. A falha vai para o log e o contrato exige lista vazia.
    console.error(`[${PROVIDER_NAME}] Falha em ${mediaType} ${tmdbId}: ${error.message}`);
    return [];
  }
}

module.exports = { getStreams };
