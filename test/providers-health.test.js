const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createTempDir } = require('./support/temp-dir');
const { createHealthService } = require('../lib/health/service');
const { createApplication, readPort } = require('../providers-health');

const MOVIE_REFERENCE = { mediaType: 'movie', tmdbId: '550', season: null, episode: null };

function tempState(t) {
  const dir = createTempDir('providers-health-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'state');
}

function manifestOf(...ids) {
  return { scrapers: ids.map((id) => ({ id, supportedTypes: ['movie'] })) };
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function makeService({
  stateDir,
  manifest = manifestOf('fonte-a', 'fonte-b'),
  readHealthCheck,
  runHealthCheck,
  publishAlert,
  lockWaitMs = 5000,
  caseTimeoutMs = 120000,
  ntfyChannel = 'topico-teste',
}) {
  const calls = [];
  const reads = [];
  const publishes = [];
  const service = createHealthService({
    rootDir: path.resolve('.'),
    manifest,
    stateDir,
    ntfyChannel,
    lockWaitMs,
    caseTimeoutMs,
    readHealthCheck: readHealthCheck || (async ({ providerId }) => {
      reads.push(providerId);
      return MOVIE_REFERENCE;
    }),
    runHealthCheck: runHealthCheck || (async ({ providerId }) => {
      calls.push(providerId);
      return { result: 'Passou', reason: null };
    }),
    publishAlert: publishAlert || (async (options) => {
      publishes.push(options);
      return true;
    }),
    sanitizeText: String,
    logger: { error: () => {} },
  });
  return { service, calls, reads, publishes };
}

async function startServer(service, t) {
  const server = http.createServer((req, res) => {
    service.handleRequest(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  return `http://127.0.0.1:${port}`;
}

async function request(url, pathname = '/') {
  const response = await fetch(`${url}${pathname}`);
  const text = await response.text();
  return {
    status: response.status,
    cacheControl: response.headers.get('cache-control'),
    contentType: response.headers.get('content-type'),
    body: text === '' ? null : JSON.parse(text),
  };
}

test('dois caminhos distintos acionam a rotação e um único provedor por requisição', async (t) => {
  const { service, calls } = makeService({ stateDir: tempState(t) });
  const url = await startServer(service, t);
  const first = await request(url, '/');
  const second = await request(url, '/qualquer-caminho?x=1');
  assert.equal(first.status, 200);
  assert.equal(first.cacheControl, 'no-store');
  assert.match(first.contentType, /application\/json/);
  assert.equal(first.body.provider, 'fonte-a');
  assert.equal(first.body.result, 'Passou');
  assert.deepEqual(first.body.case, MOVIE_REFERENCE);
  assert.equal(second.body.provider, 'fonte-b');
  assert.deepEqual(calls, ['fonte-a', 'fonte-b']);
});

test('catálogo sem provedores ativos responde 204 sem executar pacote', async (t) => {
  const { service, calls } = makeService({
    stateDir: tempState(t),
    manifest: { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'], enabled: false }] },
  });
  const url = await startServer(service, t);
  const response = await request(url, '/');
  assert.equal(response.status, 204);
  assert.equal(response.body, null);
  assert.equal(response.cacheControl, 'no-store');
  assert.deepEqual(calls, []);
});

test('Sem referência avança a rotação e não executa o pacote', async (t) => {
  const { service, calls } = makeService({
    stateDir: tempState(t),
    readHealthCheck: async ({ providerId }) => (providerId === 'fonte-a' ? null : MOVIE_REFERENCE),
  });
  const url = await startServer(service, t);
  const first = await request(url, '/');
  const second = await request(url, '/');
  const third = await request(url, '/');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { provider: 'fonte-a', result: 'Sem referência', alert: null });
  assert.equal(second.body.provider, 'fonte-b');
  assert.equal(second.body.result, 'Passou');
  assert.equal(third.body.provider, 'fonte-a');
  assert.deepEqual(calls, ['fonte-b']);
});

test('erro operacional de referência avança a rotação e responde 503', async (t) => {
  const { service } = makeService({
    stateDir: tempState(t),
    readHealthCheck: async ({ providerId }) => {
      if (providerId === 'fonte-a') throw new Error('@healthCheck duplicada em src/fonte-a/index.js');
      return MOVIE_REFERENCE;
    },
  });
  const url = await startServer(service, t);
  const first = await request(url, '/');
  const second = await request(url, '/');
  assert.equal(first.status, 503);
  assert.equal(first.body.provider, 'fonte-a');
  assert.match(first.body.error, /@healthCheck duplicada/);
  assert.equal(second.status, 200);
  assert.equal(second.body.provider, 'fonte-b');
});

test('erro operacional da avaliação avança a rotação e responde 503', async (t) => {
  const { service } = makeService({
    stateDir: tempState(t),
    runHealthCheck: async ({ providerId }) => {
      if (providerId === 'fonte-a') throw new Error('pacote de "fonte-a" indisponível');
      return { result: 'Passou', reason: null };
    },
  });
  const url = await startServer(service, t);
  const first = await request(url, '/');
  const second = await request(url, '/');
  assert.equal(first.status, 503);
  assert.equal(first.body.provider, 'fonte-a');
  assert.match(first.body.error, /pacote de "fonte-a" indisponível/);
  assert.equal(second.status, 200);
  assert.equal(second.body.provider, 'fonte-b');
});

test('falha do caso responde 200 com o resultado e o motivo', async (t) => {
  const { service } = makeService({
    stateDir: tempState(t),
    runHealthCheck: async () => ({ result: 'Falhou', reason: 'Nenhum stream válido retornado' }),
  });
  const url = await startServer(service, t);
  const response = await request(url, '/');
  assert.equal(response.status, 200);
  assert.equal(response.body.result, 'Falhou');
  assert.equal(response.body.reason, 'Nenhum stream válido retornado');
});

test('espera esgotada responde 503 sem reservar outro provedor', async (t) => {
  const { service } = makeService({
    stateDir: tempState(t),
    lockWaitMs: 50,
    runHealthCheck: async () => {
      await delay(300);
      return { result: 'Passou', reason: null };
    },
  });
  const url = await startServer(service, t);
  const firstPromise = request(url, '/');
  await delay(50);
  const second = await request(url, '/');
  const first = await firstPromise;
  assert.equal(first.status, 200);
  assert.equal(first.body.provider, 'fonte-a');
  assert.equal(second.status, 503);
  assert.match(second.body.error, /espera pela vez excedeu 50 ms/);
  const third = await request(url, '/');
  assert.equal(third.body.provider, 'fonte-b');
});

test('processos concorrentes serializam a verificação e dividem a rotação', async (t) => {
  const stateDir = tempState(t);
  const dir = createTempDir('providers-health-child-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const logFile = path.join(dir, 'log.txt');
  const script = path.join(dir, 'child.cjs');
  fs.writeFileSync(script, `
    const fs = require('node:fs');
    const { createHealthService } = require(${JSON.stringify(path.join(__dirname, '..', 'lib', 'health', 'service.js'))});
    const service = createHealthService({
      rootDir: '.',
      manifest: { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'] }, { id: 'fonte-b', supportedTypes: ['movie'] }] },
      stateDir: ${JSON.stringify(stateDir)},
      ntfyChannel: 'topico-teste',
      readHealthCheck: async () => ({ mediaType: 'movie', tmdbId: '550', season: null, episode: null }),
      runHealthCheck: async ({ providerId }) => {
        fs.appendFileSync(${JSON.stringify(logFile)}, providerId + ':start\\n');
        await new Promise((resolve) => setTimeout(resolve, 200));
        fs.appendFileSync(${JSON.stringify(logFile)}, providerId + ':end\\n');
        return { result: 'Passou', reason: null };
      },
      sanitizeText: String,
      logger: { error: () => {} },
    });
    service.runTurn().then((result) => {
      process.stdout.write(JSON.stringify(result));
    }).catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
  `);

  function runChild() {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) reject(new Error(`processo filho falhou (${code}): ${stderr}`));
        else resolve(JSON.parse(stdout));
      });
    });
  }

  const [first, second] = await Promise.all([runChild(), runChild()]);
  const providers = [first.body.provider, second.body.provider].sort();
  assert.deepEqual(providers, ['fonte-a', 'fonte-b']);
  const lines = fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^fonte-[ab]:start$/);
  assert.equal(lines[1], lines[0].replace(':start', ':end'));
  assert.match(lines[2], /^fonte-[ab]:start$/);
  assert.equal(lines[3], lines[2].replace(':start', ':end'));
  assert.notEqual(lines[0].split(':')[0], lines[2].split(':')[0]);
});

test('entrada CommonJS responde por qualquer caminho com dependências injetadas', async (t) => {
  const stateDir = tempState(t);
  const { server } = await createApplication({
    env: { PROVIDERS_HEALTH_STATE_DIR: stateDir, NTFY_CHANNEL: 'topico-teste' },
    manifest: manifestOf('fonte-a', 'fonte-b'),
    readHealthCheck: async () => MOVIE_REFERENCE,
    runHealthCheck: async ({ providerId }) => ({ result: providerId === 'fonte-a' ? 'Passou' : 'Falhou', reason: providerId === 'fonte-a' ? null : 'sem stream' }),
    publishAlert: async () => true,
    sanitizeText: String,
    logger: { error: () => {} },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const first = await request(`http://127.0.0.1:${port}`, '/');
  const second = await request(`http://127.0.0.1:${port}`, '/outro/caminho');
  assert.equal(first.status, 200);
  assert.equal(first.body.provider, 'fonte-a');
  assert.equal(second.body.provider, 'fonte-b');
  assert.equal(second.body.result, 'Falhou');
  assert.equal(second.body.reason, 'sem stream');
});

test('entrada exige diretório de estado e valores inteiros válidos', async () => {
  await assert.rejects(createApplication({ env: {} }), /PROVIDERS_HEALTH_STATE_DIR não definido/);
  const stateDir = path.join(createTempDir('providers-health-config-'), 'state');
  await assert.rejects(
    createApplication({
      env: { PROVIDERS_HEALTH_STATE_DIR: stateDir, NTFY_CHANNEL: 'topico-teste', PROVIDERS_HEALTH_CASE_TIMEOUT_MS: 'abc' },
      manifest: manifestOf('fonte-a'),
      readHealthCheck: async () => null,
      runHealthCheck: async () => ({ result: 'Passou' }),
      sanitizeText: String,
      logger: { error: () => {} },
    }),
    /PROVIDERS_HEALTH_CASE_TIMEOUT_MS inválido/,
  );
});

test('porta local aceita valor padrão, zero e intervalo válido', () => {
  assert.equal(readPort({}), 3000);
  assert.equal(readPort({ PORT: '0' }), 0);
  assert.equal(readPort({ PORT: '8080' }), 8080);
  assert.throws(() => readPort({ PORT: '70000' }), /máximo 65535/);
  assert.throws(() => readPort({ PORT: 'abc' }), /PORT inválido/);
});
