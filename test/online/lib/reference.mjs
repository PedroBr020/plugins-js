/**
 * Caso de referência da checagem de saúde.
 *
 * A declaração vive na tag `@healthCheck` do JSDoc anexado a `getStreams`. A execução reaproveita o
 * carregador e o worker da verificação online e faz uma única chamada no pacote de
 * `prism/all/all/all`, sem amostragem e sem repetição.
 */

import fs from 'node:fs';
import path from 'node:path';
import build from '../../../build.js';
import { classifyCase, OUTCOMES } from './classify.mjs';
import { resolveProviderPackage } from './loader.mjs';
import { sanitizeText } from './sanitize.mjs';
import { DEFAULT_CASE_TIMEOUT_MS, runCase } from './worker.mjs';

export const HEALTH_RESULTS = Object.freeze({
  PASSED: 'Passou',
  FAILED: 'Falhou',
});

const DECLARATION_PATTERN = /(?:^|\n)[ \t]*(?:export\s+)?(?:async\s+)?function\s+getStreams\s*\(/;
const ASSIGNMENT_PATTERN = /(?:^|\n)[ \t]*(?:export\s+)?(?:const|let|var)\s+getStreams\s*=/;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

/**
 * Lê o caso declarado em `@healthCheck` no JSDoc de `getStreams`.
 *
 * Só o bloco imediatamente anexado à declaração de `getStreams` é considerado. A ausência da tag
 * devolve `null`; tag duplicada, argumentos malformados ou tipo fora do manifest lançam erro.
 *
 * @param {{ rootDir: string, providerId: string, supportedTypes: string[] }} options - Raiz, ID e tipos do manifest.
 * @returns {{ mediaType: 'movie'|'tv', tmdbId: string, season: number|null, episode: number|null }|null} Caso declarado ou null.
 * @throws {Error} Se o `index.js` não existir, `getStreams` não for encontrado ou a tag for inválida.
 * @example
 * readHealthCheck({ rootDir: 'C:/repo', providerId: 'betor', supportedTypes: ['movie', 'tv'] });
 * // { mediaType: 'movie', tmdbId: '550', season: null, episode: null }
 */
export function readHealthCheck({ rootDir, providerId, supportedTypes }) {
  if (typeof rootDir !== 'string' || rootDir === '') throw new Error('readHealthCheck exige rootDir');
  if (typeof providerId !== 'string' || providerId === '') throw new Error('readHealthCheck exige providerId');
  if (!Array.isArray(supportedTypes) || supportedTypes.length === 0) {
    throw new Error(`provedor "${providerId}" sem supportedTypes para validar @healthCheck`);
  }

  const relative = `src/${providerId}/index.js`;
  let source;
  try {
    source = fs.readFileSync(path.join(rootDir, 'src', providerId, 'index.js'), 'utf8');
  } catch (error) {
    throw new Error(`${relative} ausente: ${error.message}`, { cause: error });
  }

  const block = attachedJsdoc(source, relative);
  if (block === null) return null;

  const values = healthCheckValues(block);
  if (values.length === 0) return null;
  if (values.length > 1) {
    throw new Error(`@healthCheck duplicada em ${relative}`);
  }

  const reference = parseHealthCheckValue(values[0], relative);
  if (!supportedTypes.includes(reference.mediaType)) {
    throw new Error(`@healthCheck com tipo "${reference.mediaType}" fora de supportedTypes em ${relative}`);
  }
  return reference;
}

/**
 * Executa o caso de referência no pacote gerado de `prism/all/all/all`.
 *
 * Falhas do caso (timeout, pacote inválido presente, nenhum stream válido) são devolvidas no
 * resultado. Problemas que impedem avaliar o caso (manifest ou pacote ausente, chave TMDB exigida
 * sem configuração) lançam erro operacional.
 *
 * @param {{ rootDir: string, providerId: string, reference: object, tmdbApiKey?: string|null, timeoutMs?: number, runCaseImpl?: Function }} options - Raiz, provedor, caso e limite.
 * @returns {Promise<{ result: string, reason: string|null, outcome: string, streamsReturned: number, usableStreams: number, warnings: string[] }>} Resultado do caso.
 * @throws {Error} Se a referência for inválida ou houver erro operacional.
 * @example
 * const result = await runHealthCheck({ rootDir, providerId: 'betor', reference, tmdbApiKey: null });
 * // result.result === 'Passou'
 */
export async function runHealthCheck({
  rootDir,
  providerId,
  reference,
  tmdbApiKey = null,
  timeoutMs = DEFAULT_CASE_TIMEOUT_MS,
  runCaseImpl = runCase,
}) {
  validateReference(reference, providerId);
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`limite do caso inválido: ${timeoutMs}`);
  }

  const combination = build.REFERENCE_COMBINATION;
  const manifestFile = path.join(rootDir, combination, 'manifest.json');
  let installedManifest;
  try {
    installedManifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  } catch (error) {
    throw new Error(`manifest instalado ausente: ${manifestFile}: ${error.message}`, { cause: error });
  }

  let packageInfo;
  try {
    packageInfo = resolveProviderPackage({ rootDir, manifest: installedManifest, providerId, combination });
  } catch (error) {
    throw new Error(`pacote de "${providerId}" indisponível: ${error.message}`, { cause: error });
  }

  const request = {
    tmdbId: reference.tmdbId,
    mediaType: reference.mediaType,
    season: reference.mediaType === 'tv' ? reference.season : null,
    episode: reference.mediaType === 'tv' ? reference.episode : null,
  };

  let raw;
  try {
    raw = await runCaseImpl({
      packagePath: packageInfo.file,
      packageHash: packageInfo.packageHash,
      providerId: packageInfo.provider.id,
      tmdbApiKey,
      request,
      timeoutMs,
    });
  } catch (error) {
    throw new Error(`falha ao executar o caso de "${providerId}": ${sanitizeText(error.message)}`, { cause: error });
  }

  if (raw.preparationError) {
    const reason = sanitizeText(raw.preparationError);
    if (raw.preparationStage !== 'load') {
      throw new Error(`preparação do pacote falhou: ${reason}`);
    }
    return failedCase({ outcome: 'Falha', reason, streamsReturned: 0, usableStreams: 0, warnings: [] });
  }

  if (raw.timedOut) {
    const timeoutSeconds = (raw.timeoutMs / 1000).toLocaleString('pt-BR');
    return failedCase({
      outcome: 'Falha',
      reason: `Execução excedeu o limite externo de ${timeoutSeconds} s`,
      streamsReturned: 0,
      usableStreams: 0,
      warnings: [],
    });
  }

  const classified = classifyCase(raw);
  if (classified.outcome === OUTCOMES.INCONCLUSIVE && /^Configuração local:/.test(classified.reason || '')) {
    throw new Error(classified.reason);
  }

  const metrics = {
    outcome: classified.outcome,
    streamsReturned: classified.streamsReturned,
    usableStreams: classified.usableStreams,
    warnings: classified.warnings,
  };
  if (classified.outcome === OUTCOMES.RESOLVED) {
    return { result: HEALTH_RESULTS.PASSED, reason: null, ...metrics };
  }
  return failedCase({
    ...metrics,
    reason: sanitizeText(classified.reason || 'Nenhum stream válido retornado'),
  });
}

/**
 * Localiza o bloco JSDoc imediatamente anterior à declaração de `getStreams`.
 *
 * @param {string} source - Conteúdo de `src/<id>/index.js`.
 * @param {string} relative - Caminho relativo usado nas mensagens.
 * @returns {string|null} Texto interno do bloco ou null quando não existe JSDoc anexado.
 * @throws {Error} Se `getStreams` não estiver declarado no arquivo.
 */
function attachedJsdoc(source, relative) {
  const match = DECLARATION_PATTERN.exec(source) || ASSIGNMENT_PATTERN.exec(source);
  if (!match) throw new Error(`getStreams não encontrado em ${relative}`);
  const start = match.index + (match[0].startsWith('\n') ? 1 : 0);
  const before = source.slice(0, start).replace(/\s+$/, '');
  if (!before.endsWith('*/')) return null;
  const open = before.lastIndexOf('/**');
  if (open === -1) return null;
  return before.slice(open + 3, before.length - 2);
}

/**
 * Extrai os valores das tags `@healthCheck` de um bloco JSDoc.
 *
 * @param {string} block - Texto interno do bloco.
 * @returns {string[]} Valores encontrados, na ordem do comentário.
 * @example
 * healthCheckValues(' * @healthCheck movie 550'); // ['movie 550']
 */
function healthCheckValues(block) {
  const values = [];
  for (const line of block.split(/\r?\n/)) {
    const text = line.replace(/^\s*\*?\s?/, '');
    const match = /^@healthCheck(?:\s+(.*))?$/.exec(text);
    if (match) values.push((match[1] || '').trim());
  }
  return values;
}

/**
 * Valida e normaliza o valor de uma tag `@healthCheck`.
 *
 * @param {string} value - Conteúdo após o nome da tag.
 * @param {string} relative - Caminho relativo usado nas mensagens.
 * @returns {{ mediaType: 'movie'|'tv', tmdbId: string, season: number|null, episode: number|null }} Caso normalizado.
 * @throws {Error} Se o tipo, a quantidade de argumentos ou algum valor forem inválidos.
 * @example
 * parseHealthCheckValue('tv 46260 1 1', 'src/fonte/index.js');
 * // { mediaType: 'tv', tmdbId: '46260', season: 1, episode: 1 }
 */
function parseHealthCheckValue(value, relative) {
  const [mediaType, ...args] = value.split(/\s+/).filter(Boolean);
  if (!mediaType) throw new Error(`@healthCheck vazia em ${relative}`);

  if (mediaType === 'movie') {
    if (args.length !== 1) {
      throw new Error(`@healthCheck em ${relative} exige "movie <tmdbId>"`);
    }
    return {
      mediaType,
      tmdbId: positiveId(args[0], relative, 'tmdbId'),
      season: null,
      episode: null,
    };
  }

  if (mediaType === 'tv') {
    if (args.length !== 3) {
      throw new Error(`@healthCheck em ${relative} exige "tv <tmdbId> <temporada> <episódio>"`);
    }
    return {
      mediaType,
      tmdbId: positiveId(args[0], relative, 'tmdbId'),
      season: positiveInteger(args[1], relative, 'temporada'),
      episode: positiveInteger(args[2], relative, 'episódio'),
    };
  }

  throw new Error(`@healthCheck com tipo inválido em ${relative}: "${mediaType}"`);
}

/**
 * Valida um ID numérico positivo e o devolve como texto.
 *
 * @param {string} value - Valor lido da tag.
 * @param {string} relative - Caminho relativo usado nas mensagens.
 * @param {string} field - Nome do campo.
 * @returns {string} ID validado.
 * @throws {Error} Se o valor não for um inteiro positivo.
 */
function positiveId(value, relative, field) {
  if (!POSITIVE_INTEGER.test(value)) {
    throw new Error(`@healthCheck com ${field} inválido em ${relative}: "${value}"`);
  }
  return value;
}

/**
 * Valida um número inteiro positivo.
 *
 * @param {string} value - Valor lido da tag.
 * @param {string} relative - Caminho relativo usado nas mensagens.
 * @param {string} field - Nome do campo.
 * @returns {number} Número validado.
 * @throws {Error} Se o valor não for um inteiro positivo.
 */
function positiveInteger(value, relative, field) {
  if (!POSITIVE_INTEGER.test(value)) {
    throw new Error(`@healthCheck com ${field} inválido em ${relative}: "${value}"`);
  }
  return Number(value);
}

/**
 * Confere o formato do caso recebido para execução.
 *
 * @param {object} reference - Caso declarado.
 * @param {string} providerId - ID usado nas mensagens.
 * @returns {void}
 * @throws {Error} Se o caso estiver incompleto ou com coordenadas incompatíveis com o tipo.
 */
function validateReference(reference, providerId) {
  if (!reference || typeof reference !== 'object') {
    throw new Error(`referência ausente para "${providerId}"`);
  }
  if (reference.mediaType !== 'movie' && reference.mediaType !== 'tv') {
    throw new Error(`referência de "${providerId}" com mediaType inválido: "${reference.mediaType}"`);
  }
  if (typeof reference.tmdbId !== 'string' || !POSITIVE_INTEGER.test(reference.tmdbId)) {
    throw new Error(`referência de "${providerId}" com tmdbId inválido: "${reference.tmdbId}"`);
  }
  if (reference.mediaType === 'movie') {
    if (reference.season !== null || reference.episode !== null) {
      throw new Error(`referência de "${providerId}" para filme exige season e episode nulos`);
    }
    return;
  }
  if (!Number.isInteger(reference.season) || reference.season <= 0
    || !Number.isInteger(reference.episode) || reference.episode <= 0) {
    throw new Error(`referência de "${providerId}" para série exige temporada e episódio positivos`);
  }
}

/**
 * Monta um resultado de falha do caso.
 *
 * @param {{ outcome: string, reason: string, streamsReturned: number, usableStreams: number, warnings: string[] }} options - Dados do caso.
 * @returns {object} Resultado normalizado.
 */
function failedCase({ outcome, reason, streamsReturned, usableStreams, warnings }) {
  return {
    result: HEALTH_RESULTS.FAILED,
    reason,
    outcome,
    streamsReturned,
    usableStreams,
    warnings,
  };
}
