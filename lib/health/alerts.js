/**
 * Ocorrências e alertas do monitor de saúde.
 *
 * A ocorrência é identificada pelo provedor e pelas coordenadas exatas do caso. Uma falha abre uma
 * pendência persistida antes do POST; a resposta 2xx confirma a entrega. Falhas repetidas do mesmo
 * caso são suprimidas enquanto a ocorrência estiver confirmada, e uma resolução a encerra sem envio.
 */

const { randomUUID } = require('node:crypto');
const { withTransaction } = require('./state');

const NTFY_BASE_URL = 'https://ntfy.sh';
const DEFAULT_NTFY_TIMEOUT_MS = 5000;
const CHANNEL_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const ALERT_STATUS = Object.freeze({
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  ENDED: 'Encerrado',
});

/**
 * Valida o nome do tópico do ntfy.
 *
 * @param {unknown} value - Valor de `NTFY_CHANNEL`.
 * @returns {string} Canal validado.
 * @throws {Error} Se estiver ausente ou fora do formato permitido.
 * @example
 * validateNtfyChannel('nuvio-health_2026'); // 'nuvio-health_2026'
 */
function validateNtfyChannel(value) {
  if (typeof value !== 'string' || !CHANNEL_PATTERN.test(value)) {
    throw new Error('NTFY_CHANNEL inválido: use de 1 a 64 caracteres entre letras ASCII, números, hífen e sublinhado');
  }
  return value;
}

/**
 * Normaliza as coordenadas do caso para a chave da ocorrência.
 *
 * Filme usa temporada e episódio zero; série mantém os números positivos.
 *
 * @param {{ mediaType: 'movie'|'tv', tmdbId: string, season: number|null, episode: number|null }} reference - Caso de referência.
 * @returns {{ mediaType: string, tmdbId: string, season: number, episode: number }} Coordenadas normalizadas.
 * @throws {Error} Se o caso estiver incompleto.
 */
function caseCoordinates(reference) {
  if (!reference || typeof reference !== 'object') throw new Error('referência ausente');
  if (reference.mediaType !== 'movie' && reference.mediaType !== 'tv') {
    throw new Error(`referência com mediaType inválido: "${reference.mediaType}"`);
  }
  if (typeof reference.tmdbId !== 'string' || !/^[1-9]\d*$/.test(reference.tmdbId)) {
    throw new Error(`referência com tmdbId inválido: "${reference.tmdbId}"`);
  }
  if (reference.mediaType === 'movie') {
    return { mediaType: 'movie', tmdbId: reference.tmdbId, season: 0, episode: 0 };
  }
  if (!Number.isInteger(reference.season) || reference.season <= 0
    || !Number.isInteger(reference.episode) || reference.episode <= 0) {
    throw new Error('referência de série exige temporada e episódio positivos');
  }
  return {
    mediaType: 'tv',
    tmdbId: reference.tmdbId,
    season: reference.season,
    episode: reference.episode,
  };
}

/**
 * Remove ocorrências do provedor que não pertencem à referência atual.
 *
 * Sem referência, todas as ocorrências do provedor são encerradas. A substituição do caso anotado
 * encerra a ocorrência anterior.
 *
 * @param {object} db - Conexão dentro da transação.
 * @param {string} providerId - ID base do provedor.
 * @param {object|null} reference - Caso atual ou null.
 * @returns {void}
 * @example
 * reconcileReference(db, 'fonte-a', { mediaType: 'movie', tmdbId: '550', season: null, episode: null });
 */
function reconcileReference(db, providerId, reference) {
  if (reference === null) {
    db.prepare('DELETE FROM occurrences WHERE provider_id = ?').run(providerId);
    return;
  }
  const coordinates = caseCoordinates(reference);
  db.prepare(`
    DELETE FROM occurrences
    WHERE provider_id = ? AND (
      media_type <> ? OR tmdb_id <> ? OR season <> ? OR episode <> ?
    )
  `).run(providerId, coordinates.mediaType, coordinates.tmdbId, coordinates.season, coordinates.episode);
}

/**
 * Registra o resultado de um caso e devolve a situação do alerta.
 *
 * Sucesso encerra a ocorrência exata. Falha com ocorrência confirmada apenas atualiza o motivo e o
 * horário, sem novo envio. Falha com pendência devolve o trabalho de entrega para nova tentativa.
 * Falha inédita abre uma ocorrência pendente com identificador estável.
 *
 * @param {{ db: object, providerId: string, reference: object, verification: { result: string, reason?: string|null }, now?: () => Date, alertIdFactory?: () => string, sanitizeText?: Function }} options - Contexto da ocorrência.
 * @returns {{ alert: { id: string, status: string }|null, job: object|null }} Situação e entrega pendente.
 * @throws {Error} Se o resultado não for reconhecido ou a referência for inválida.
 * @example
 * const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference, verification });
 */
function recordCaseOutcome({
  db,
  providerId,
  reference,
  verification,
  now = () => new Date(),
  alertIdFactory = randomUUID,
  sanitizeText = (value) => String(value ?? ''),
}) {
  if (!verification || (verification.result !== 'Passou' && verification.result !== 'Falhou')) {
    throw new Error(`resultado do caso inválido: "${verification && verification.result}"`);
  }
  const coordinates = caseCoordinates(reference);
  const where = 'provider_id = ? AND media_type = ? AND tmdb_id = ? AND season = ? AND episode = ?';
  const key = [providerId, coordinates.mediaType, coordinates.tmdbId, coordinates.season, coordinates.episode];

  if (verification.result === 'Passou') {
    db.prepare(`DELETE FROM occurrences WHERE ${where}`).run(...key);
    return { alert: null, job: null };
  }

  const nowIso = now().toISOString();
  const reason = sanitizeText(verification.reason || 'Falha sem motivo informado', { maxLength: 300 });
  const existing = db.prepare(`SELECT status, alert_id, opened_at FROM occurrences WHERE ${where}`).get(...key);
  if (existing) {
    db.prepare(`UPDATE occurrences SET reason = ?, last_failure_at = ? WHERE ${where}`)
      .run(reason, nowIso, ...key);
    const alert = {
      id: existing.alert_id,
      status: existing.status === 'confirmed' ? ALERT_STATUS.CONFIRMED : ALERT_STATUS.PENDING,
    };
    const job = existing.status === 'pending'
      ? {
        id: existing.alert_id,
        providerId,
        reference: coordinates,
        reason,
        openedAt: existing.opened_at,
        lastFailureAt: nowIso,
      }
      : null;
    return { alert, job };
  }

  const alertId = alertIdFactory();
  db.prepare(`
    INSERT INTO occurrences
      (provider_id, media_type, tmdb_id, season, episode, status, alert_id, reason, opened_at, confirmed_at, last_failure_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, NULL, ?)
  `).run(providerId, coordinates.mediaType, coordinates.tmdbId, coordinates.season, coordinates.episode,
    alertId, reason, nowIso, nowIso);
  return {
    alert: { id: alertId, status: ALERT_STATUS.PENDING },
    job: {
      id: alertId,
      providerId,
      reference: coordinates,
      reason,
      openedAt: nowIso,
      lastFailureAt: nowIso,
    },
  };
}

/**
 * Tenta entregar uma pendência depois do commit da rotação.
 *
 * A transação curta relê a ocorrência; se ela já foi confirmada, encerrada ou substituída, o envio
 * não acontece. O POST ocorre antes da confirmação no disco. Uma falha mantém a pendência.
 *
 * @param {{ stateDir: string, job: object, channel: string, publish: Function, waitMs?: number, sleepImpl?: Function, now?: () => Date }} options - Contexto da entrega.
 * @returns {Promise<{ id: string, status: string }|null>} Situação final do alerta.
 * @throws {Error} Se a transação curta não puder ser aberta.
 * @example
 * const alert = await deliverPendingAlert({ stateDir, job, channel, publish: publishNtfy });
 */
async function deliverPendingAlert({
  stateDir,
  job,
  channel,
  publish,
  waitMs,
  sleepImpl,
  now = () => new Date(),
}) {
  if (!job) return null;
  if (typeof publish !== 'function') throw new Error('deliverPendingAlert exige publish');
  const coordinates = job.reference;
  const key = [job.providerId, coordinates.mediaType, coordinates.tmdbId, coordinates.season, coordinates.episode];

  return withTransaction({ stateDir, waitMs, sleepImpl }, async (db) => {
    const row = db.prepare(`
      SELECT status, alert_id FROM occurrences
      WHERE provider_id = ? AND media_type = ? AND tmdb_id = ? AND season = ? AND episode = ?
    `).get(...key);
    if (!row || row.alert_id !== job.id) return { id: job.id, status: ALERT_STATUS.ENDED };
    if (row.status === 'confirmed') return { id: job.id, status: ALERT_STATUS.CONFIRMED };
    if (row.status !== 'pending') return { id: job.id, status: ALERT_STATUS.ENDED };

    const delivered = await publish({ channel, job });
    if (!delivered) return { id: job.id, status: ALERT_STATUS.PENDING };

    db.prepare(`
      UPDATE occurrences SET status = 'confirmed', confirmed_at = ?
      WHERE provider_id = ? AND media_type = ? AND tmdb_id = ? AND season = ? AND episode = ?
        AND alert_id = ? AND status = 'pending'
    `).run(now().toISOString(), ...key, job.id);
    return { id: job.id, status: ALERT_STATUS.CONFIRMED };
  });
}

/**
 * Publica a pendência no ntfy.sh.
 *
 * @param {{ channel: string, job: object, fetchImpl?: Function, timeoutMs?: number }} options - Canal, pendência e transporte.
 * @returns {Promise<boolean>} True quando o ntfy responde 2xx.
 * @throws {Error} Se o canal ou o limite forem inválidos.
 * @example
 * const delivered = await publishNtfy({ channel: 'topico-teste', job });
 */
async function publishNtfy({
  channel,
  job,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_NTFY_TIMEOUT_MS,
}) {
  validateNtfyChannel(channel);
  if (!job || typeof job !== 'object') throw new Error('publishNtfy exige um trabalho de alerta');
  if (typeof fetchImpl !== 'function') throw new Error('publishNtfy exige fetch');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`limite do ntfy inválido: ${timeoutMs}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${NTFY_BASE_URL}/${channel}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        Title: `providers-health: ${job.providerId}`,
        Priority: 'high',
        Tags: 'warning',
      },
      body: formatAlertMessage(job),
      signal: controller.signal,
    });
    await response.text();
    return response.ok === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Formata o corpo sanitizado da notificação.
 *
 * @param {{ providerId: string, reference: { mediaType: string, tmdbId: string, season: number, episode: number }, reason: string, lastFailureAt: string, id: string }} job - Pendência.
 * @returns {string} Texto com provedor, caso, motivo, horário e identificador.
 * @example
 * formatAlertMessage(job);
 */
function formatAlertMessage(job) {
  const coordinates = job.reference;
  const media = coordinates.mediaType === 'tv'
    ? `tv ${coordinates.tmdbId} S${coordinates.season}E${coordinates.episode}`
    : `movie ${coordinates.tmdbId}`;
  return [
    `Provedor: ${job.providerId}`,
    `Caso: ${media}`,
    `Motivo: ${job.reason}`,
    `Horário: ${job.lastFailureAt}`,
    `Alerta: ${job.id}`,
  ].join('\n');
}

module.exports = {
  ALERT_STATUS,
  DEFAULT_NTFY_TIMEOUT_MS,
  caseCoordinates,
  deliverPendingAlert,
  formatAlertMessage,
  publishNtfy,
  reconcileReference,
  recordCaseOutcome,
  validateNtfyChannel,
};
