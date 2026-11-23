/**
 * Orquestração de uma requisição do monitor de saúde.
 *
 * Cada requisição reserva a vez, seleciona o próximo provedor ativo, lê o caso de referência e faz
 * uma única tentativa no pacote implantado. A rotação avança mesmo quando o provedor não tem
 * referência ou quando um erro operacional impede a avaliação, mas não avança se a reserva ou a
 * persistência falharem.
 */

const {
  DEFAULT_NTFY_TIMEOUT_MS,
  deliverPendingAlert,
  publishNtfy,
  reconcileReference,
  recordCaseOutcome,
  validateNtfyChannel,
} = require('./alerts');
const { activeProviderIds, withTurn } = require('./state');

const DEFAULT_CASE_TIMEOUT_MS = 120000;
const DEFAULT_LOCK_WAIT_MS = 15000;

/**
 * Cria o serviço com um único comportamento para qualquer caminho HTTP.
 *
 * @param {{ rootDir: string, manifest: object, stateDir: string, tmdbApiKey?: string|null, caseTimeoutMs?: number, lockWaitMs?: number, readHealthCheck: Function, runHealthCheck: Function, sanitizeText?: Function, logger?: { error: Function } }} options - Dependências e configuração.
 * @returns {{ handleRequest: (req: object, res: object) => Promise<void>, runTurn: () => Promise<{ statusCode: number, body: object|null }>, activeIds: string[] }} Serviço pronto.
 * @throws {Error} Se uma dependência obrigatória faltar ou um limite for inválido.
 * @example
 * const service = createHealthService({ rootDir, manifest, stateDir, readHealthCheck, runHealthCheck });
 * const result = await service.runTurn();
 */
function createHealthService({
  rootDir,
  manifest,
  stateDir,
  tmdbApiKey = null,
  ntfyChannel,
  caseTimeoutMs = DEFAULT_CASE_TIMEOUT_MS,
  lockWaitMs = DEFAULT_LOCK_WAIT_MS,
  ntfyTimeoutMs = DEFAULT_NTFY_TIMEOUT_MS,
  readHealthCheck,
  runHealthCheck,
  publishAlert = publishNtfy,
  sanitizeText = (value) => String(value ?? ''),
  now = () => new Date(),
  alertIdFactory,
  logger = console,
}) {
  if (typeof rootDir !== 'string' || rootDir === '') throw new Error('createHealthService exige rootDir');
  if (typeof stateDir !== 'string' || stateDir.trim() === '') throw new Error('createHealthService exige stateDir');
  if (typeof readHealthCheck !== 'function') throw new Error('createHealthService exige readHealthCheck');
  if (typeof runHealthCheck !== 'function') throw new Error('createHealthService exige runHealthCheck');
  if (typeof publishAlert !== 'function') throw new Error('createHealthService exige publishAlert');
  if (!Number.isInteger(caseTimeoutMs) || caseTimeoutMs <= 0) {
    throw new Error(`limite do caso inválido: ${caseTimeoutMs}`);
  }
  if (!Number.isInteger(lockWaitMs) || lockWaitMs < 0) {
    throw new Error(`espera pela vez inválida: ${lockWaitMs}`);
  }
  if (!Number.isInteger(ntfyTimeoutMs) || ntfyTimeoutMs <= 0) {
    throw new Error(`limite do ntfy inválido: ${ntfyTimeoutMs}`);
  }
  validateNtfyChannel(ntfyChannel);

  const activeIds = activeProviderIds(manifest);
  const providers = new Map(manifest.scrapers.map((scraper) => [scraper.id, scraper]));

  async function runTurn() {
    if (activeIds.length === 0) return { statusCode: 204, body: null };

    let turn;
    try {
      turn = await withTurn({ stateDir, activeIds, waitMs: lockWaitMs }, async ({ db, selectedProviderId }) => {
        const provider = providers.get(selectedProviderId);
        if (!provider) {
          throw new Error(`provedor selecionado ausente do manifest: ${selectedProviderId}`);
        }
        let reference;
        try {
          reference = await readHealthCheck({
            rootDir,
            providerId: provider.id,
            supportedTypes: provider.supportedTypes,
          });
        } catch (error) {
          const message = sanitizeText(error && error.message ? error.message : error);
          logger.error(`[providers-health] ${provider.id}: ${message}`);
          return { statusCode: 503, body: { provider: provider.id, error: message } };
        }
        if (reference === null) {
          reconcileReference(db, provider.id, null);
          return { statusCode: 200, body: { provider: provider.id, result: 'Sem referência', alert: null } };
        }

        let verification;
        try {
          verification = await runHealthCheck({
            rootDir,
            providerId: provider.id,
            reference,
            tmdbApiKey,
            timeoutMs: caseTimeoutMs,
          });
        } catch (error) {
          const message = sanitizeText(error && error.message ? error.message : error);
          logger.error(`[providers-health] ${provider.id}: ${message}`);
          return { statusCode: 503, body: { provider: provider.id, error: message } };
        }
        if (!verification || (verification.result !== 'Passou' && verification.result !== 'Falhou')) {
          throw new Error(`resultado do caso inválido: "${verification && verification.result}"`);
        }

        reconcileReference(db, provider.id, reference);
        const outcome = recordCaseOutcome({
          db,
          providerId: provider.id,
          reference,
          verification,
          now,
          alertIdFactory,
          sanitizeText,
        });
        return {
          statusCode: 200,
          body: {
            provider: provider.id,
            case: reference,
            result: verification.result,
            reason: verification.reason ? sanitizeText(verification.reason) : null,
            alert: outcome.alert,
          },
          job: outcome.job,
        };
      });
    } catch (error) {
      const message = sanitizeText(error && error.message ? error.message : error);
      logger.error(`[providers-health] estado: ${message}`);
      return { statusCode: 503, body: { error: message } };
    }

    if (turn === null) return { statusCode: 204, body: null };
    if (turn.job) {
      try {
        turn.body.alert = await deliverPendingAlert({
          stateDir,
          job: turn.job,
          channel: ntfyChannel,
          publish: (options) => publishAlert({ ...options, timeoutMs: ntfyTimeoutMs }),
          waitMs: lockWaitMs,
          now,
        });
      } catch (error) {
        const message = sanitizeText(error && error.message ? error.message : error);
        logger.error(`[providers-health] alerta ${turn.job.id}: ${message}`);
        turn.body.alert = { id: turn.job.id, status: 'Pendente' };
      }
    }
    return turn;
  }

  async function handleRequest(req, res) {
    let response;
    try {
      response = await runTurn();
    } catch (error) {
      const message = sanitizeText(error && error.message ? error.message : error);
      logger.error(`[providers-health] requisição: ${message}`);
      response = { statusCode: 503, body: { error: message } };
    }
    res.statusCode = response.statusCode;
    res.setHeader('Cache-Control', 'no-store');
    if (response.body === null) {
      res.end();
      return;
    }
    const payload = JSON.stringify(response.body);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', Buffer.byteLength(payload));
    res.end(payload);
  }

  return { handleRequest, runTurn, activeIds };
}

module.exports = {
  DEFAULT_CASE_TIMEOUT_MS,
  DEFAULT_LOCK_WAIT_MS,
  createHealthService,
};
