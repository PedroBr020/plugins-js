/**
 * Registro do resumo da última rodada em `providers.md`.
 */

import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import build from '../../../build.js';
import { readProvidersTable, renderProviderRow } from './providers-document.mjs';

/**
 * Atualiza somente a linha do provedor avaliado.
 *
 * @param {{ rootDir: string, report: object }} options - Raiz do repositório e relatório da rodada.
 * @returns {{ changed: boolean, status: string, file: string, date: string }} Resultado.
 * @throws {Error} Se a combinação, a tabela ou o provedor forem inválidos.
 * @example
 * const result = recordRun({ rootDir: 'C:/repo', report });
 * // result.status === 'Estável'
 */
export function recordRun({ rootDir, report }) {
  if (report.identity.combination !== build.REFERENCE_COMBINATION) {
    throw new Error(`registro público exige ${build.REFERENCE_COMBINATION}`);
  }
  const file = path.join(rootDir, 'providers.md');
  const original = fs.readFileSync(file, 'utf8');
  const rows = readProvidersTable(original);
  const row = rows.find(({ id }) => id === report.provider.id);
  if (!row) throw new Error(`provedor "${report.provider.id}" não está na tabela de providers.md`);
  const updated = renderProviderRow(row, report);
  const changed = row.line !== updated;
  if (changed) {
    atomicWrite(file, original.replace(row.line, () => updated));
  }
  return { changed, status: report.summary.status, file, date: report.generatedAt.slice(0, 10) };
}

/**
 * Grava o documento de forma atômica.
 * @param {string} file - Caminho final.
 * @param {string} content - Conteúdo.
 * @returns {void}
 * @throws {Error} Se a gravação ou a troca falharem.
 */
function atomicWrite(file, content) {
  const temp = path.join(path.dirname(file), `.providers.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(temp, content, 'utf8');
    renameWithRetry(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw new Error(`falha ao gravar providers.md de forma atômica: ${error.message}`, { cause: error });
  }
}

/**
 * Troca o temporário pelo arquivo final, repetindo em bloqueios transitórios do Windows.
 * @param {string} temp - Arquivo temporário.
 * @param {string} file - Arquivo final.
 * @returns {void}
 * @throws {Error} Se a troca continuar bloqueada após as tentativas.
 */
function renameWithRetry(temp, file) {
  const retryable = new Set(['EPERM', 'EACCES', 'EBUSY']);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      fs.renameSync(temp, file);
      return;
    } catch (error) {
      if (!retryable.has(error.code) || attempt === 9) throw error;
      sleepSync(10 * (attempt + 1));
    }
  }
}

/**
 * Espera síncrona curta, sem depender de timers assíncronos.
 * @param {number} milliseconds - Tempo de espera.
 * @returns {void}
 */
function sleepSync(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}
