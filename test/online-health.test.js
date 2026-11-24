const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const build = require('../build.js');
const { createTempDir } = require('./support/temp-dir');

const VALID_STREAM = {
  url: 'https://cdn.example/video.m3u8',
  quality: '1080p',
  language: 'Dublado',
  name: 'Fonte 1080p',
  title: 'Fonte 1080p',
};
const CATALOG = '# Catálogo de provedores\n';
const RESULT_OK = { streams: [VALID_STREAM] };

let runHealthSuite;

test.before(async () => {
  ({ runHealthSuite } = await import('./online/health.mjs'));
});

function prepareRoot(t, providers) {
  const rootDir = createTempDir('online-health-');
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const installedDir = path.join(rootDir, build.REFERENCE_COMBINATION);
  const packagesDir = path.join(rootDir, 'prism', 'providers');
  fs.mkdirSync(path.join(rootDir, 'src'), { recursive: true });
  fs.mkdirSync(installedDir, { recursive: true });
  fs.mkdirSync(packagesDir, { recursive: true });
  const scrapers = providers.map(({ id, name = id, enabled = true, supportedTypes = ['movie'] }) => ({
    id, name, enabled, supportedTypes,
  }));
  fs.writeFileSync(path.join(rootDir, 'src', 'manifest.json'), JSON.stringify({ scrapers }));
  fs.writeFileSync(path.join(installedDir, 'manifest.json'), JSON.stringify({
    scrapers: scrapers.map(({ id }) => ({
      id: build.variantScraperId(id, build.REFERENCE_COMBINATION),
      filename: `${build.PUBLIC_ORIGIN}/prism/providers/${id}.js`,
    })),
  }));
  fs.writeFileSync(path.join(rootDir, 'providers.md'), CATALOG);
  for (const { id, tag, enabled } of providers) {
    if (enabled === false) continue;
    const sourceDir = path.join(rootDir, 'src', id);
    fs.mkdirSync(sourceDir, { recursive: true });
    const code = 'function getStreams() { return []; }\nmodule.exports = { getStreams };\n';
    fs.writeFileSync(path.join(sourceDir, 'index.js'), tag ? `/**\n * @healthCheck ${tag}\n */\n${code}` : code);
    fs.writeFileSync(path.join(packagesDir, `${id}.js`), code);
  }
  return rootDir;
}

test('executa uma referência por vez em ordem de ID e continua após falhas', async (t) => {
  const rootDir = prepareRoot(t, [
    { id: 'fonte-d', supportedTypes: ['movie', 'tv'], tag: 'tv 46260 2 3' },
    { id: 'fonte-desativada', enabled: false },
    { id: 'fonte-c', name: 'Fonte C', tag: 'movie inválido' },
    { id: 'fonte-b' },
    { id: 'fonte-a', name: 'Fonte A', supportedTypes: ['movie', 'tv'], tag: 'movie 550' },
  ]);
  const firstCase = Promise.withResolvers();
  const requests = [];
  const lines = [];
  let tick = 0;
  const round = runHealthSuite({
    rootDir,
    env: { TMDB_API_KEY: ' chave-de-teste ' },
    now: () => (tick += 1284),
    log: (line) => lines.push(line),
    runCaseImpl: (options) => {
      requests.push(options);
      return requests.length === 1 ? firstCase.promise : RESULT_OK;
    },
  });

  try {
    assert.deepEqual(lines, ['[1/4] fonte-a · ⏳ Verificando']);
    assert.equal(requests.length, 1);
  } finally {
    firstCase.resolve({ streams: [] });
  }
  assert.equal(await round, 1);
  assert.deepEqual(requests.map(({ providerId, request }) => ({ providerId, request })), [
    { providerId: 'fonte-a--all-all-all', request: { tmdbId: '550', mediaType: 'movie', season: null, episode: null } },
    { providerId: 'fonte-d--all-all-all', request: { tmdbId: '46260', mediaType: 'tv', season: 2, episode: 3 } },
  ]);
  assert.equal(requests[0].packagePath, path.join(rootDir, 'prism', 'providers', 'fonte-a.js'));
  assert.equal(requests[0].tmdbApiKey, 'chave-de-teste');
  assert.equal(fs.readFileSync(path.join(rootDir, 'providers.md'), 'utf8'), CATALOG);
  assert.deepEqual(lines.slice(1, 7), [
    '[1/4] fonte-a · ❌ Falhou · 1,3 s · Nenhum stream válido retornado',
    '---',
    '[2/4] fonte-b · ⏳ Verificando',
    '[2/4] fonte-b · ⚪ Sem referência · 1,3 s',
    '---',
    '[3/4] fonte-c · ⏳ Verificando',
  ]);
  assert.ok(lines[7].startsWith('[3/4] fonte-c · ⚠️ Erro operacional · 1,3 s · @healthCheck'));
  assert.deepEqual(lines.slice(8), [
    '---',
    '[4/4] fonte-d · ⏳ Verificando',
    '[4/4] fonte-d · ✅ Passou · 1,3 s',
    'Total 4 · ✅ Passou 1 · ❌ Falhou 1 · ⚪ Sem referência 1 · ⚠️ Erro operacional 1',
    'Tempo médio · 1,3 s',
    'Mais rápidos · Fonte A (1,3 s), Fonte C (1,3 s), fonte-d (1,3 s)',
    'Mais lentos · Fonte A (1,3 s), Fonte C (1,3 s), fonte-d (1,3 s)',
    'Provedores com erro · Fonte A, Fonte C',
  ]);
});

test('calcula a média e mostra os três menores e maiores tempos', async (t) => {
  const rootDir = prepareRoot(t, [
    { id: 'fonte-a', name: 'Fonte A', tag: 'movie 1' },
    { id: 'fonte-b', name: 'Fonte B', tag: 'movie 2' },
    { id: 'fonte-c', name: 'Fonte C', tag: 'movie 3' },
    { id: 'fonte-d', name: 'Fonte D', tag: 'movie 4' },
    { id: 'fonte-e', name: 'Fonte E', tag: 'movie 5' },
    { id: 'fonte-f', name: 'Fonte F' },
  ]);
  const durations = [2500, 4100, 1200, 680, 2100];
  const lines = [];
  let time = 0;
  await runHealthSuite({
    rootDir,
    env: {},
    now: () => time,
    log: (line) => lines.push(line),
    runCaseImpl: async ({ request }) => {
      time += durations[Number(request.tmdbId) - 1];
      return RESULT_OK;
    },
  });
  assert.deepEqual(lines.slice(-4), [
    'Tempo médio · 2,1 s',
    'Mais rápidos · Fonte D (0,7 s), Fonte C (1,2 s), Fonte E (2,1 s)',
    'Mais lentos · Fonte B (4,1 s), Fonte A (2,5 s), Fonte E (2,1 s)',
    'Provedores com erro · Nenhum',
  ]);
});

test('exibe duração e diagnóstico sanitizado para timeout e falha da fonte', async (t) => {
  const rootDir = prepareRoot(t, [
    { id: 'fonte-a', tag: 'movie 550' },
    { id: 'fonte-b', tag: 'movie 551' },
    { id: 'fonte-c', tag: 'movie 552' },
  ]);
  const lines = [];
  const tmdbApiKey = 'chave-curta-de-teste';
  let time = 0;
  const code = await runHealthSuite({
    rootDir,
    env: { TMDB_API_KEY: tmdbApiKey },
    now: () => time,
    log: (line) => lines.push(line),
    runCaseImpl: async ({ timeoutMs, request }) => {
      if (request.tmdbId === '550') {
        time += timeoutMs;
        return { timedOut: true, timeoutMs };
      }
      time += 12;
      if (request.tmdbId === '551') {
        return {
          streams: [],
          consoleMessages: {
            error: [
              `falha em https://cdn.example/filme?sig=assinatura magnet:?xt=urn:btih:valor com ${tmdbApiKey} password="senha de teste"\nCookie: sessao=privada; outro=secreto`,
            ],
          },
        };
      }
      return RESULT_OK;
    },
  });
  assert.equal(code, 1);
  assert.equal(lines[1], '[1/3] fonte-a · ❌ Falhou · 120,0 s · Execução excedeu o limite externo de 120 s');
  assert.ok(lines[4].startsWith('[2/3] fonte-b · ❌ Falhou · 0,0 s · falha em'));
  assert.doesNotMatch(lines[4], /cdn\.example|assinatura|magnet:\?|chave-curta-de-teste|senha de teste|privada|secreto/);
  assert.equal(lines[6], '[3/3] fonte-c · ⏳ Verificando');
  assert.equal(lines[7], '[3/3] fonte-c · ✅ Passou · 0,0 s');
});

test('retorna zero se todos passam e reinicia a lista a cada rodada', async (t) => {
  const rootDir = prepareRoot(t, [{ id: 'fonte', tag: 'movie 550' }]);
  const lines = [];
  const options = { rootDir, env: {}, runCaseImpl: async () => RESULT_OK, log: (line) => lines.push(line) };
  assert.equal(await runHealthSuite(options), 0);
  assert.equal(await runHealthSuite(options), 0);
  assert.equal(lines[0], '[1/1] fonte · ⏳ Verificando');
  assert.equal(lines[7], lines[0]);
});

test('informa rodada vazia e erro no manifest com códigos distintos', async (t) => {
  const rootDir = prepareRoot(t, [{ id: 'fonte', enabled: false }]);
  const lines = [];
  const options = { rootDir, env: {}, log: (line) => lines.push(line) };
  assert.equal(await runHealthSuite(options), 0);
  assert.deepEqual(lines, ['Nenhum provedor ativo.']);

  fs.writeFileSync(path.join(rootDir, 'src', 'manifest.json'), 'null');
  assert.equal(await runHealthSuite(options), 1);
  assert.equal(lines[1], '⚠️ Erro operacional no manifest de origem · manifest sem a lista scrapers');
});
