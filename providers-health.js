#!/usr/bin/env node
/**
 * Monitor de saúde dos provedores para o Plesk.
 *
 * Aplicação Node.js com um único manipulador HTTP: qualquer caminho recebido seleciona o próximo
 * provedor ativo e executa um caso de referência no pacote de `prism/all/all/all`. O Passenger
 * intercepta a primeira chamada a `listen()`; fora dele, `PORT` define a porta local.
 */

const http = require('node:http');
const path = require('node:path');
const build = require('./build.js');
const { DEFAULT_NTFY_TIMEOUT_MS } = require('./lib/health/alerts');
const {
  DEFAULT_CASE_TIMEOUT_MS,
  DEFAULT_LOCK_WAIT_MS,
  createHealthService,
} = require('./lib/health/service');

const DEFAULT_PORT = 3000;

/**
 * Lê um inteiro positivo do ambiente.
 *
 * @param {NodeJS.ProcessEnv} env - Ambiente.
 * @param {string} name - Nome da variável.
 * @param {number} fallback - Valor quando a variável está ausente.
 * @param {{ allowZero?: boolean }} [options] - Permite zero quando necessário.
 * @returns {number} Valor validado.
 * @throws {Error} Se o valor não for um inteiro no intervalo aceito.
 * @example
 * readInteger({ PROVIDERS_HEALTH_CASE_TIMEOUT_MS: '90000' }, 'PROVIDERS_HEALTH_CASE_TIMEOUT_MS', 120000);
 * // 90000
 */
function readInteger(env, name, fallback, { allowZero = false } = {}) {
  const value = env[name];
  if (value === undefined || value === '') return fallback;
  if (!/^\d+$/.test(value)) throw new Error(`${name} inválido: "${value}" (use inteiro)`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || (!allowZero && number <= 0)) {
    throw new Error(`${name} inválido: "${value}" (use inteiro ${allowZero ? 'não negativo' : 'positivo'})`);
  }
  return number;
}

/**
 * Lê a porta local usada fora do Passenger.
 *
 * @param {NodeJS.ProcessEnv} env - Ambiente.
 * @returns {number} Porta entre 0 e 65535.
 * @throws {Error} Se o valor for inválido.
 * @example
 * readPort({ PORT: '8080' }); // 8080
 */
function readPort(env) {
  const port = readInteger(env, 'PORT', DEFAULT_PORT, { allowZero: true });
  if (port > 65535) throw new Error(`PORT inválida: "${port}" (máximo 65535)`);
  return port;
}

/**
 * Monta o serviço e o servidor HTTP sem iniciar a escuta.
 *
 * @param {{ env?: NodeJS.ProcessEnv, rootDir?: string, manifest?: object, readHealthCheck?: Function, runHealthCheck?: Function, sanitizeText?: Function, logger?: object }} [options] - Ambiente, raiz e dependências injetáveis.
 * @returns {Promise<{ service: object, server: object }>} Serviço e servidor prontos.
 * @throws {Error} Se a configuração obrigatória faltar ou o manifest não puder ser lido.
 * @example
 * const { server } = await createApplication();
 * server.listen(0);
 */
async function createApplication({
  env = process.env,
  rootDir = __dirname,
  manifest,
  readHealthCheck,
  runHealthCheck,
  publishAlert,
  sanitizeText,
  now,
  alertIdFactory,
  logger = console,
} = {}) {
  const stateDir = env.PROVIDERS_HEALTH_STATE_DIR;
  if (typeof stateDir !== 'string' || stateDir.trim() === '') {
    throw new Error('PROVIDERS_HEALTH_STATE_DIR não definido');
  }

  const manifestData = manifest || build.readManifestSource(rootDir);
  let readImpl = readHealthCheck;
  let runImpl = runHealthCheck;
  let sanitizeImpl = sanitizeText;
  if (typeof readImpl !== 'function' || typeof runImpl !== 'function' || typeof sanitizeImpl !== 'function') {
    const [referenceModule, sanitizeModule] = await Promise.all([
      import('./test/online/lib/reference.mjs'),
      import('./test/online/lib/sanitize.mjs'),
    ]);
    readImpl = readImpl || referenceModule.readHealthCheck;
    runImpl = runImpl || referenceModule.runHealthCheck;
    sanitizeImpl = sanitizeImpl || sanitizeModule.sanitizeText;
  }

  const service = createHealthService({
    rootDir: path.resolve(rootDir),
    manifest: manifestData,
    stateDir,
    tmdbApiKey: env.TMDB_API_KEY || null,
    ntfyChannel: env.NTFY_CHANNEL,
    caseTimeoutMs: readInteger(env, 'PROVIDERS_HEALTH_CASE_TIMEOUT_MS', DEFAULT_CASE_TIMEOUT_MS),
    lockWaitMs: readInteger(env, 'PROVIDERS_HEALTH_LOCK_WAIT_MS', DEFAULT_LOCK_WAIT_MS, { allowZero: true }),
    ntfyTimeoutMs: readInteger(env, 'PROVIDERS_HEALTH_NTFY_TIMEOUT_MS', DEFAULT_NTFY_TIMEOUT_MS),
    readHealthCheck: readImpl,
    runHealthCheck: runImpl,
    publishAlert,
    sanitizeText: sanitizeImpl,
    now,
    alertIdFactory,
    logger,
  });

  const server = http.createServer((req, res) => {
    service.handleRequest(req, res).catch((error) => {
      logger.error(`[providers-health] falha inesperada: ${sanitizeImpl(error.message)}`);
      if (!res.headersSent) {
        res.statusCode = 503;
        res.setHeader('Cache-Control', 'no-store');
        res.end();
      } else {
        res.destroy();
      }
    });
  });

  return { service, server };
}

/**
 * Inicia a aplicação.
 *
 * @returns {Promise<void>}
 * @throws {Error} Se a configuração for inválida ou a porta não puder ser aberta.
 */
async function main() {
  const { server } = await createApplication();
  const port = readPort(process.env);
  server.listen(port, () => {
    console.log(`[providers-health] ouvindo na porta ${port}`);
  });
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`[providers-health] ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { createApplication, readPort };
