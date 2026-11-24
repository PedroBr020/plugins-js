const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createTempDir } = require('./support/temp-dir');
const build = require('../build.js');

const ROOT = path.join(__dirname, '..');

const VALID_STREAM = {
  url: 'https://cdn.example/video.m3u8',
  quality: '1080p',
  language: 'Dublado',
  name: 'Fonte 1080p',
  title: 'Fonte 1080p',
};

const MOVIE_REFERENCE = { mediaType: 'movie', tmdbId: '550', season: null, episode: null };

let referenceModule;

test.before(async () => {
  referenceModule = await import('./online/lib/reference.mjs');
});

function tempRoot(t, prefix = 'online-reference-') {
  const dir = createTempDir(prefix);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeProvider(root, id, source) {
  const dir = path.join(root, 'src', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.js'), source);
}

function jsdocSource(tagLine, body = 'async function getStreams(tmdbId, mediaType, season, episode) { return []; }') {
  return `/**\n * Documentação.\n * ${tagLine}\n */\n${body}\n\nmodule.exports = { getStreams };\n`;
}

test('leitura aceita filme declarado no JSDoc de getStreams', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', jsdocSource('@healthCheck movie 550'));
  assert.deepEqual(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie', 'tv'] }),
    MOVIE_REFERENCE,
  );
});

test('leitura aceita série com temporada e episódio', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', jsdocSource('@healthCheck tv 46260 1 1'));
  assert.deepEqual(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie', 'tv'] }),
    { mediaType: 'tv', tmdbId: '46260', season: 1, episode: 1 },
  );
});

test('provedor sem tag devolve ausência de referência', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', jsdocSource('@param {string} tmdbId - ID.'));
  assert.equal(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    null,
  );
  writeProvider(root, 'sem-doc', 'async function getStreams() { return []; }\n');
  assert.equal(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'sem-doc', supportedTypes: ['movie'] }),
    null,
  );
});

test('tag duplicada é erro de configuração', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', jsdocSource('@healthCheck movie 550\n * @healthCheck movie 551'));
  assert.throws(
    () => referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    /@healthCheck duplicada em src\/fonte\/index\.js/,
  );
});

test('valores inválidos da tag são rejeitados', (t) => {
  const root = tempRoot(t);
  const cases = [
    ['@healthCheck', /@healthCheck vazia/],
    ['@healthCheck movie 0', /tmdbId inválido/],
    ['@healthCheck movie -1', /tmdbId inválido/],
    ['@healthCheck movie 12x', /tmdbId inválido/],
    ['@healthCheck movie 550 1', /exige "movie <tmdbId>"/],
    ['@healthCheck movie', /exige "movie <tmdbId>"/],
    ['@healthCheck tv 46260 1', /exige "tv <tmdbId> <temporada> <episódio>"/],
    ['@healthCheck tv 46260 0 1', /temporada inválido/],
    ['@healthCheck tv 46260 1 0', /episódio inválido/],
    ['@healthCheck tv 46260 1 1 1', /exige "tv <tmdbId> <temporada> <episódio>"/],
    ['@healthCheck serie 46260 1 1', /tipo inválido em .*: "serie"/],
  ];
  for (const [tag, pattern] of cases) {
    writeProvider(root, 'fonte', jsdocSource(tag));
    assert.throws(
      () => referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie', 'tv'] }),
      pattern,
      tag,
    );
  }
});

test('tipo fora do manifest é erro de configuração', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', jsdocSource('@healthCheck tv 46260 1 1'));
  assert.throws(
    () => referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    /tipo "tv" fora de supportedTypes/,
  );
});

test('tag em comentário de outra função é ignorada', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', [
    '/**',
    ' * Extrai streams.',
    ' * @healthCheck movie 550',
    ' */',
    'function extractStreams() { return []; }',
    '',
    '/**',
    ' * Função chamada pelo app.',
    ' */',
    'async function getStreams() { return extractStreams(); }',
    '',
    'module.exports = { getStreams };',
    '',
  ].join('\n'));
  assert.equal(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    null,
  );
});

test('comentário separado da declaração não é anexado', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', [
    '/**',
    ' * @healthCheck movie 550',
    ' */',
    'const PROVIDER_NAME = "Fonte";',
    '',
    'async function getStreams() { return []; }',
    '',
  ].join('\n'));
  assert.equal(
    referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    null,
  );
});

test('arquivo sem getStreams e index.js ausente falham de forma explícita', (t) => {
  const root = tempRoot(t);
  writeProvider(root, 'fonte', 'module.exports = {};\n');
  assert.throws(
    () => referenceModule.readHealthCheck({ rootDir: root, providerId: 'fonte', supportedTypes: ['movie'] }),
    /getStreams não encontrado em src\/fonte\/index\.js/,
  );
  assert.throws(
    () => referenceModule.readHealthCheck({ rootDir: root, providerId: 'fantasma', supportedTypes: ['movie'] }),
    /src\/fantasma\/index\.js ausente/,
  );
});

test('execução usa uma única chamada com as coordenadas do caso', async () => {
  const calls = [];
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: { mediaType: 'tv', tmdbId: '1396', season: 1, episode: 1 },
    tmdbApiKey: null,
    runCaseImpl: async (options) => {
      calls.push(options);
      return { streams: [VALID_STREAM], consoleMessages: { error: [], warn: [] } };
    },
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].request, { tmdbId: '1396', mediaType: 'tv', season: 1, episode: 1 });
  assert.equal(calls[0].providerId, 'betor--all-all-all');
  assert.equal(calls[0].packagePath, path.join(ROOT, 'prism', 'providers', 'betor.js'));
  assert.equal(result.result, 'Passou');
  assert.equal(result.usableStreams, 1);
  assert.equal(result.outcome, 'Resolvido');
  assert.equal(result.reason, null);
});

test('filme envia temporada e episódio nulos', async () => {
  const calls = [];
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: MOVIE_REFERENCE,
    runCaseImpl: async (options) => {
      calls.push(options);
      return { streams: [VALID_STREAM], consoleMessages: { error: [], warn: [] } };
    },
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].request, { tmdbId: '550', mediaType: 'movie', season: null, episode: null });
  assert.equal(result.result, 'Passou');
});

test('retorno vazio é falha do caso', async () => {
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: MOVIE_REFERENCE,
    runCaseImpl: async () => ({ streams: [], consoleMessages: { error: [], warn: [] } }),
  });
  assert.equal(result.result, 'Falhou');
  assert.equal(result.outcome, 'Sem resultado');
  assert.match(result.reason, /Nenhum stream válido retornado/);
});

test('stream fora do contrato é falha do caso', async () => {
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: MOVIE_REFERENCE,
    runCaseImpl: async () => ({
      streams: [{ ...VALID_STREAM, title: '' }],
      consoleMessages: { error: [], warn: [] },
    }),
  });
  assert.equal(result.result, 'Falhou');
  assert.match(result.reason, /Nenhum stream compatível/);
});

test('pacote presente e inválido é falha do caso', async () => {
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: MOVIE_REFERENCE,
    runCaseImpl: async () => ({ preparationError: 'pacote não exporta getStreams', preparationStage: 'load' }),
  });
  assert.equal(result.result, 'Falhou');
  assert.equal(result.reason, 'pacote não exporta getStreams');
});

test('prazo atingido é falha do caso', async () => {
  const result = await referenceModule.runHealthCheck({
    rootDir: ROOT,
    providerId: 'betor',
    reference: MOVIE_REFERENCE,
    timeoutMs: 50,
    runCaseImpl: async () => ({ timedOut: true, timeoutMs: 50 }),
  });
  assert.equal(result.result, 'Falhou');
  assert.match(result.reason, /limite externo de 0,05 s/);
});

test('erro de chave TMDB é configuração local, não falha do caso', async () => {
  await assert.rejects(
    referenceModule.runHealthCheck({
      rootDir: ROOT,
      providerId: 'betor',
      reference: MOVIE_REFERENCE,
      runCaseImpl: async () => ({
        thrownError: { message: 'TMDB_API_KEY indisponível: o app não forneceu a chave do TMDB ao plugin' },
      }),
    }),
    /Configuração local:.*TMDB_API_KEY/,
  );
  await assert.rejects(
    referenceModule.runHealthCheck({
      rootDir: ROOT,
      providerId: 'betor',
      reference: MOVIE_REFERENCE,
      runCaseImpl: async () => ({
        streams: [],
        consoleMessages: { error: ['[Fonte] chave TMDB ausente'], warn: [] },
      }),
    }),
    /Configuração local:/,
  );
});

test('leitura e verificação do pacote são erros operacionais', async () => {
  for (const preparationStage of ['read', 'verify', 'worker']) {
    await assert.rejects(
      referenceModule.runHealthCheck({
        rootDir: ROOT,
        providerId: 'betor',
        reference: MOVIE_REFERENCE,
        runCaseImpl: async () => ({ preparationError: 'falha local', preparationStage }),
      }),
      /preparação do pacote falhou: falha local/,
    );
  }
});

test('manifest instalado ausente é erro operacional', async (t) => {
  const root = tempRoot(t);
  await assert.rejects(
    referenceModule.runHealthCheck({ rootDir: root, providerId: 'betor', reference: MOVIE_REFERENCE }),
    /manifest instalado ausente/,
  );
});

test('pacote ausente é erro operacional', async (t) => {
  const root = tempRoot(t);
  const dir = path.join(root, 'prism', 'all', 'all', 'all');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
    scrapers: [{
      id: 'fantasma--all-all-all',
      filename: `${build.PUBLIC_ORIGIN}/prism/providers/fantasma.js`,
    }],
  }));
  await assert.rejects(
    referenceModule.runHealthCheck({ rootDir: root, providerId: 'fantasma', reference: MOVIE_REFERENCE }),
    /pacote de "fantasma" indisponível: pacote ausente/,
  );
});

test('referência malformada é rejeitada antes da execução', async () => {
  const invalid = [
    null,
    { mediaType: 'anime', tmdbId: '1', season: null, episode: null },
    { mediaType: 'movie', tmdbId: 550, season: null, episode: null },
    { mediaType: 'movie', tmdbId: '550', season: 1, episode: 1 },
    { mediaType: 'tv', tmdbId: '46260', season: 0, episode: 1 },
  ];
  for (const reference of invalid) {
    await assert.rejects(
      referenceModule.runHealthCheck({ rootDir: ROOT, providerId: 'betor', reference }),
      /referência/,
    );
  }
});
