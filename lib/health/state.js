/**
 * Estado local do monitor de saúde em SQLite.
 *
 * A rotação é reservada com `BEGIN IMMEDIATE`: enquanto uma verificação está em andamento, outra
 * requisição, inclusive de outro processo, aguarda de forma assíncrona. O commit grava junto a
 * posição da rotação e o que o manipulador tiver escrito na mesma transação. Se o processo terminar
 * antes do commit, o SQLite desfaz a transação e a posição anterior é preservada.
 */

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const STATE_FILE_NAME = 'providers-health.sqlite';
const DEFAULT_LOCK_WAIT_MS = 15000;
const RETRY_INTERVAL_MS = 50;
const SQLITE_BUSY = 5;
const SQLITE_LOCKED = 6;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS rotation (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_provider_id TEXT
  );
  INSERT OR IGNORE INTO rotation (id, last_provider_id) VALUES (1, NULL);
  CREATE TABLE IF NOT EXISTS occurrences (
    provider_id TEXT NOT NULL,
    media_type TEXT NOT NULL,
    tmdb_id TEXT NOT NULL,
    season INTEGER NOT NULL,
    episode INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed')),
    alert_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    opened_at TEXT NOT NULL,
    confirmed_at TEXT,
    last_failure_at TEXT NOT NULL,
    PRIMARY KEY (provider_id, media_type, tmdb_id, season, episode)
  );
`;

/**
 * Lista os IDs ativos do manifest em ordem lexicográfica.
 *
 * @param {{ scrapers: Array<{ id: string, enabled?: boolean }> }} manifest - Cadastro de provedores.
 * @returns {string[]} IDs ativos, sem repetição.
 * @throws {Error} Se o manifest não tiver a lista `scrapers`.
 * @example
 * activeProviderIds({ scrapers: [{ id: 'b' }, { id: 'a', enabled: false }] }); // ['b']
 */
function activeProviderIds(manifest) {
  if (!manifest || !Array.isArray(manifest.scrapers)) {
    throw new Error('manifest sem a lista scrapers');
  }
  const ids = manifest.scrapers
    .filter((scraper) => scraper && scraper.enabled !== false)
    .map((scraper) => scraper.id)
    .filter((id) => typeof id === 'string' && id !== '');
  return [...new Set(ids)].sort();
}

/**
 * Escolhe o próximo provedor depois da última posição persistida, voltando ao primeiro após o último.
 *
 * Um ID removido do manifest não impede a escolha: vale o primeiro ativo lexicograficamente maior.
 * Sem posição anterior, o primeiro ativo é escolhido.
 *
 * @param {string[]} activeIds - IDs ativos em ordem lexicográfica.
 * @param {string|null} lastProviderId - Última posição confirmada, mesmo que tenha saído do manifest.
 * @returns {string|null} Próximo ID ou null quando não há provedores ativos.
 * @example
 * nextProviderId(['fonte-a', 'fonte-c'], 'fonte-b'); // 'fonte-c'
 */
function nextProviderId(activeIds, lastProviderId) {
  if (!Array.isArray(activeIds) || activeIds.length === 0) return null;
  if (lastProviderId === null || lastProviderId === undefined) return activeIds[0];
  const next = activeIds.find((id) => id > lastProviderId);
  return next === undefined ? activeIds[0] : next;
}

/**
 * Reserva a vez, entrega a transação ao manipulador e confirma junto a posição da rotação.
 *
 * O manipulador recebe `{ db, lastProviderId, selectedProviderId }`, pode gravar outras tabelas e
 * deve concluir normalmente para o commit. Se lançar erro, a transação é desfeita e a posição
 * anterior continua valendo.
 *
 * @param {{ stateDir: string, activeIds: string[], waitMs?: number, sleepImpl?: (ms: number) => Promise<void> }} options - Diretório persistente, IDs ativos e limite de espera.
 * @param {(context: { db: object, lastProviderId: string|null, selectedProviderId: string }) => Promise<*>} handler - Trabalho executado dentro da transação.
 * @returns {Promise<*|null>} Resultado do manipulador ou null quando não há provedores ativos.
 * @throws {Error} Se o diretório for inválido, a espera esgotar ou o SQLite falhar.
 * @example
 * await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
 */
async function withTurn({ stateDir, activeIds, waitMs = DEFAULT_LOCK_WAIT_MS, sleepImpl = sleep }, handler) {
  if (!Array.isArray(activeIds)) throw new Error('activeIds deve ser uma lista');
  if (typeof handler !== 'function') throw new Error('withTurn exige um manipulador');
  if (activeIds.length === 0) return null;

  return withTransaction({ stateDir, waitMs, sleepImpl }, async (db) => {
    const row = db.prepare('SELECT last_provider_id FROM rotation WHERE id = 1').get();
    const lastProviderId = row && row.last_provider_id !== undefined ? row.last_provider_id : null;
    const selectedProviderId = nextProviderId(activeIds, lastProviderId);
    if (selectedProviderId === null) return null;
    const result = await handler({ db, lastProviderId, selectedProviderId });
    db.prepare('UPDATE rotation SET last_provider_id = ? WHERE id = 1').run(selectedProviderId);
    return result;
  });
}

/**
 * Abre uma transação de escrita curta no estado local.
 *
 * O manipulador recebe a conexão já dentro de `BEGIN IMMEDIATE` e pode ler ou gravar. Se lançar
 * erro, tudo é desfeito. A conexão é fechada ao final.
 *
 * @param {{ stateDir: string, waitMs?: number, sleepImpl?: (ms: number) => Promise<void> }} options - Diretório persistente e limite de espera.
 * @param {(db: object) => Promise<*>} handler - Trabalho executado dentro da transação.
 * @returns {Promise<*>} Resultado do manipulador.
 * @throws {Error} Se o diretório for inválido, a espera esgotar ou o SQLite falhar.
 * @example
 * await withTransaction({ stateDir }, async (db) => db.prepare('SELECT 1').get());
 */
async function withTransaction({ stateDir, waitMs = DEFAULT_LOCK_WAIT_MS, sleepImpl = sleep }, handler) {
  if (typeof stateDir !== 'string' || stateDir.trim() === '') {
    throw new Error('PROVIDERS_HEALTH_STATE_DIR não definido');
  }
  if (typeof handler !== 'function') throw new Error('withTransaction exige um manipulador');
  if (!Number.isInteger(waitMs) || waitMs < 0) throw new Error(`espera pela vez inválida: ${waitMs}`);

  const directory = path.resolve(stateDir);
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, STATE_FILE_NAME);
  const db = new DatabaseSync(file);
  let inTransaction = false;
  try {
    db.exec('PRAGMA busy_timeout = 0');
    await beginImmediate(db, waitMs, sleepImpl);
    inTransaction = true;
    db.exec(SCHEMA);
    const result = await handler(db);
    db.exec('COMMIT');
    inTransaction = false;
    return result;
  } catch (error) {
    if (inTransaction) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // A transação já foi desfeita pelo SQLite; a falha original é a que importa.
      }
    }
    throw error;
  } finally {
    db.close();
  }
}

/**
 * Tenta iniciar a transação de escrita, aguardando de forma assíncrona enquanto outro processo ocupa a vez.
 *
 * @param {object} db - Conexão SQLite exclusiva da requisição.
 * @param {number} waitMs - Limite total de espera em milissegundos.
 * @param {(ms: number) => Promise<void>} sleepImpl - Espera assíncrona.
 * @returns {Promise<void>}
 * @throws {Error} Se a espera esgotar ou o erro não for de bloqueio.
 */
async function beginImmediate(db, waitMs, sleepImpl) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      db.exec('BEGIN IMMEDIATE');
      return;
    } catch (error) {
      if (!isBusy(error)) throw error;
      if (Date.now() >= deadline) {
        const timeout = new Error(`espera pela vez excedeu ${waitMs} ms`);
        timeout.code = 'HEALTH_STATE_BUSY';
        throw timeout;
      }
      await sleepImpl(RETRY_INTERVAL_MS);
    }
  }
}

/**
 * Confere se o erro do SQLite indica bloqueio por outra conexão.
 *
 * @param {Error & { errcode?: number }} error - Erro lançado pelo SQLite.
 * @returns {boolean} True para SQLITE_BUSY ou SQLITE_LOCKED.
 */
function isBusy(error) {
  return Boolean(error) && (error.errcode === SQLITE_BUSY || error.errcode === SQLITE_LOCKED);
}

/**
 * Espera assíncrona padrão.
 *
 * @param {number} milliseconds - Tempo em milissegundos.
 * @returns {Promise<void>} Promessa resolvida após a espera.
 */
function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

module.exports = {
  DEFAULT_LOCK_WAIT_MS,
  STATE_FILE_NAME,
  activeProviderIds,
  nextProviderId,
  withTransaction,
  withTurn,
};
