/**
 * Leitura, apresentação e conferência da tabela de `providers.md`.
 */

import { DEFAULT_SAMPLE_SIZE, OUTCOMES, STATUSES, statusForTypes } from './classify.mjs';

const MEDIA_TYPES = ['movie', 'tv'];
const NICHES = ['anime', 'dorama', 'novela', 'donghua'];
const CATALOGS = [...MEDIA_TYPES, ...NICHES];
const HEADERS = ['Provedor', ...CATALOGS, 'Tipo', 'Status', 'Última verificação'];
const HEADER = formatRow(HEADERS);
const SEPARATOR = formatRow(HEADERS.map(() => '---'));
const STATUS_EMOJI = {
  [STATUSES.STABLE]: '🟢',
  [STATUSES.PARTIAL]: '🔵',
  [STATUSES.UNSTABLE]: '🔴',
  [STATUSES.UNVERIFIED]: '🟠',
  [STATUSES.DISABLED]: '⚫',
};
const FORBIDDEN = /\b(?:https?:\/\/|magnet:\?)|(?:api[_-]?key|token|secret|password|authorization|cookie|signature|sig|expires)=|\b[a-f0-9]{64}\b/i;

/**
 * Lê a tabela única e preserva as linhas originais para atualização pontual.
 * @param {string} markdown - Documento Markdown.
 * @returns {object[]} Linhas da tabela.
 * @throws {Error} Se a estrutura do documento ou de uma linha for inválida.
 */
export function readProvidersTable(markdown) {
  const [title, blank, header, separator, ...lines] = markdown.trimEnd().split(/\r?\n/);
  if (title !== '# Provedores' || blank !== '' || header !== HEADER || separator !== SEPARATOR) {
    throw new Error('cabeçalho inválido na tabela de providers.md');
  }
  if (FORBIDDEN.test(markdown)) {
    throw new Error('providers.md contém URL, credencial ou hash não permitido no resumo público');
  }
  return lines.map((line) => {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length !== HEADERS.length + 2 || cells[0] !== '' || cells.at(-1) !== '') {
      throw new Error('providers.md deve conter somente a tabela de provedores');
    }
    const [, idCell, ...data] = cells;
    const id = idCell.match(/^`([a-z0-9-]+)`$/)?.[1];
    const results = Object.fromEntries(CATALOGS.map((catalog, index) => [catalog, data[index]]));
    const [type, statusDisplay, date] = data.slice(CATALOGS.length);
    if (!id || !/^(\d{4}-\d{2}-\d{2}|—)$/.test(date)) {
      throw new Error(`linha inválida na tabela de providers.md: "${idCell}"`);
    }
    if (type !== 'P2P' && type !== 'HTTP') {
      throw new Error(`tipo de entrega inválido para "${id}": "${type}"`);
    }
    return { line, id, results, type, statusDisplay, date };
  });
}

/**
 * Renderiza o resumo público de uma rodada.
 * @param {{id: string, type: string}} row - Identificação e tipo de entrega do provedor.
 * @param {{provider: object, cases: object[], summary: object, generatedAt: string}} report - Rodada online.
 * @returns {string} Linha Markdown.
 */
export function renderProviderRow({ id, type }, { provider, cases, summary, generatedAt }) {
  const mediaResults = MEDIA_TYPES.map((type) => {
    if (!provider.supportedTypes.includes(type)) return '❌';
    const sample = cases.filter((item) => item.mediaType === type);
    return renderResult(sample, DEFAULT_SAMPLE_SIZE);
  });
  const nicheResults = NICHES.map((tag) => {
    const sample = cases.filter((item) => item.tags.includes(tag));
    return renderResult(sample, sample.length);
  });
  return formatRow([
    `\`${id}\``, ...mediaResults, ...nicheResults, type, renderStatus(summary.status), generatedAt.slice(0, 10),
  ]);
}

/**
 * Valida a tabela e a coerência do resumo com os tipos ativos no manifest.
 * @param {{markdown: string, manifest: object}} options - Documento e manifest.
 * @returns {object[]} Linhas validadas.
 * @throws {Error} Se houver divergência com o manifest ou os resultados.
 */
export function validateProvidersDocument({ markdown, manifest }) {
  const rows = readProvidersTable(markdown);
  const manifestIds = manifest.scrapers.map((scraper) => scraper.id).sort();
  const rowIds = rows.map((row) => row.id).sort();
  if (JSON.stringify(rowIds) !== JSON.stringify(manifestIds)) {
    throw new Error(`tabela de providers.md diverge do manifest: ${rowIds.join(', ')}`);
  }
  for (const scraper of manifest.scrapers) {
    const row = rows.find(({ id }) => id === scraper.id);
    const totals = { resolved: 0, sampled: 0 };
    const states = [];
    for (const type of MEDIA_TYPES) {
      const value = row.results[type];
      if (!scraper.supportedTypes.includes(type)) {
        if (value !== '❌') throw new Error(`"${scraper.id}" não suporta ${type}`);
        continue;
      }
      const result = parseResult(value);
      if (result.sampled !== 0 && result.sampled !== DEFAULT_SAMPLE_SIZE) {
        throw new Error(`amostra inválida para "${scraper.id}" em ${type}`);
      }
      totals.resolved += result.resolved;
      totals.sampled += result.sampled;
      states.push(result.state);
    }

    for (const niche of NICHES) {
      const result = parseResult(row.results[niche]);
      if (result.resolved > totals.resolved || result.sampled > totals.sampled) {
        throw new Error(`resultado de ${niche} excede a amostra de "${scraper.id}"`);
      }
    }

    const expected = renderStatus(statusForTypes(scraper.enabled, states));
    if (row.statusDisplay !== expected) {
      throw new Error(`status de "${scraper.id}" na tabela é "${row.statusDisplay}", esperado "${expected}"`);
    }
    if (row.date === '—' && totals.sampled > 0) {
      throw new Error(`última verificação de "${scraper.id}" sem data`);
    }
  }
  return rows;
}

function formatRow(cells) {
  return `| ${cells.join(' | ')} |`;
}

function renderStatus(status) {
  const emoji = STATUS_EMOJI[status];
  if (!emoji) throw new Error(`status desconhecido: "${status}"`);
  return `${emoji} ${status}`;
}

function renderResult(cases, sampled) {
  if (cases.length === 0) return '—';
  const resolved = cases.filter((item) => item.outcome === OUTCOMES.RESOLVED).length;
  if (resolved > 0) return `✅ ${resolved}/${sampled}`;
  if (cases.length < sampled || cases.some((item) => item.outcome === OUTCOMES.INCONCLUSIVE)) {
    return `0/${sampled} inconclusivo`;
  }
  return `❌ 0/${sampled}`;
}

function parseResult(value) {
  if (value === '—') return { resolved: 0, sampled: 0, state: 'indeterminate' };
  const positive = value.match(/^✅ ([1-9]\d*)\/([1-9]\d*)$/u);
  if (positive && Number(positive[1]) <= Number(positive[2])) {
    return { resolved: Number(positive[1]), sampled: Number(positive[2]), state: 'resolved' };
  }
  const negative = value.match(/^❌ 0\/([1-9]\d*)$/u);
  if (negative) return { resolved: 0, sampled: Number(negative[1]), state: 'empty' };
  const inconclusive = value.match(/^0\/([1-9]\d*) inconclusivo$/);
  if (inconclusive) return { resolved: 0, sampled: Number(inconclusive[1]), state: 'indeterminate' };
  throw new Error(`resultado de catálogo inválido: "${value}"`);
}
