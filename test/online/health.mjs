import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import build from '../../build.js';
import { readTmdbApiKey } from './lib/fetch.mjs';
import { HEALTH_RESULTS, readHealthCheck, runHealthCheck } from './lib/reference.mjs';
import { sanitizeText } from './lib/sanitize.mjs';

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url));
const NO_REFERENCE = 'Sem referência';
const OPERATIONAL_ERROR = 'Erro operacional';
const RESULT_ICONS = {
  [HEALTH_RESULTS.PASSED]: '✅',
  [HEALTH_RESULTS.FAILED]: '❌',
  [NO_REFERENCE]: '⚪',
  [OPERATIONAL_ERROR]: '⚠️',
};

/**
 * Verifica em sequência o caso de referência dos provedores ativos do manifest.
 * @param {{ rootDir?: string, env?: NodeJS.ProcessEnv, runCaseImpl?: Function, now?: () => number, log?: Function }} [options] - Ambiente da rodada e pontos de substituição em testes.
 * @returns {Promise<number>} Código de saída da rodada.
 */
export async function runHealthSuite({
  rootDir = ROOT_DIR,
  env = process.env,
  runCaseImpl,
  now = () => performance.now(),
  log = console.log,
} = {}) {
  const tmdbApiKey = readTmdbApiKey(env);
  let scrapers;
  try {
    scrapers = build.readManifestSource(rootDir)?.scrapers;
    if (!Array.isArray(scrapers)) throw new Error('manifest sem a lista scrapers');
  } catch (error) {
    log(`${RESULT_ICONS[OPERATIONAL_ERROR]} ${OPERATIONAL_ERROR} no manifest de origem · ${diagnostic(error, tmdbApiKey)}`);
    return 1;
  }

  const providers = new Map();
  for (const scraper of scrapers) {
    if (scraper && scraper.enabled !== false && typeof scraper.id === 'string' && scraper.id !== '') {
      providers.set(scraper.id, scraper);
    }
  }
  if (providers.size === 0) {
    log('Nenhum provedor ativo.');
    return 0;
  }

  const totals = new Map(Object.keys(RESULT_ICONS).map((result) => [result, 0]));
  const timings = [];
  const errors = [];

  const providerIds = [...providers.keys()].sort();
  for (const [index, providerId] of providerIds.entries()) {
    const position = index + 1;
    const label = `[${position}/${providers.size}] ${providerId}`;
    if (index > 0) log('---');
    log(`${label} · ⏳ Verificando`);
    const startedAt = now();
    const { name, supportedTypes } = providers.get(providerId);
    let result = NO_REFERENCE;
    let reason = null;
    try {
      const reference = readHealthCheck({ rootDir, providerId, supportedTypes });
      if (reference !== null) {
        ({ result, reason } = await runHealthCheck({ rootDir, providerId, reference, tmdbApiKey, runCaseImpl }));
      }
    } catch (error) {
      result = OPERATIONAL_ERROR;
      reason = error;
    }
    const durationMs = now() - startedAt;
    const detail = reason === null ? '' : ` · ${diagnostic(reason, tmdbApiKey)}`;
    log(`${label} · ${RESULT_ICONS[result]} ${result} · ${formatDuration(durationMs)}${detail}`);
    totals.set(result, totals.get(result) + 1);
    if (result !== NO_REFERENCE) timings.push({ name, durationMs });
    if (result === HEALTH_RESULTS.FAILED || result === OPERATIONAL_ERROR) errors.push(name);
  }

  const summary = [...totals].map(([result, count]) => `${RESULT_ICONS[result]} ${result} ${count}`);
  log(`Total ${providers.size} · ${summary.join(' · ')}`);
  const totalMs = timings.reduce((sum, { durationMs }) => sum + durationMs, 0);
  const average = timings.length > 0 ? formatDuration(totalMs / timings.length) : '—';
  const fastest = timings.toSorted((left, right) => left.durationMs - right.durationMs);
  const slowest = timings.toSorted((left, right) => right.durationMs - left.durationMs);
  log(`Tempo médio · ${average}`);
  log(`Mais rápidos · ${formatRanking(fastest)}`);
  log(`Mais lentos · ${formatRanking(slowest)}`);
  log(`Provedores com erro · ${errors.join(', ') || 'Nenhum'}`);
  return totals.get(HEALTH_RESULTS.PASSED) === providers.size ? 0 : 1;
}

/** @param {number} durationMs - Tempo decorrido em milissegundos. */
function formatDuration(durationMs) {
  return `${(durationMs / 1000).toFixed(1).replace('.', ',')} s`;
}

/** @param {{ name: string, durationMs: number }[]} timings - Tempos na ordem de exibição. */
function formatRanking(timings) {
  return timings.slice(0, 3).map(({ name, durationMs }) => `${name} (${formatDuration(durationMs)})`).join(', ') || '—';
}

/**
 * @param {unknown} value - Erro ou motivo recebido do verificador.
 * @param {string|null} tmdbApiKey - Chave que deve ser removida do diagnóstico.
 * @returns {string} Diagnóstico pronto para exibição.
 */
function diagnostic(value, tmdbApiKey) {
  const message = String(value?.message ?? value);
  const redacted = tmdbApiKey === null ? message : message.replaceAll(tmdbApiKey, '<redacted>');
  return sanitizeText(redacted) || 'Diagnóstico indisponível';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runHealthSuite();
}
