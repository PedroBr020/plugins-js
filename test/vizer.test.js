const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildProvider } = require('../build.js');
const { createTempDir } = require('./support/temp-dir');

const FIXTURES = path.join(__dirname, 'fixtures', 'vizer');
const read = (name) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

const SITE = 'https://vizer.courses';
const PLAYER_PATH = '/player/index.php';
const SOURCES_PATH = '/player/sources.php';
const REDIRECT_PATH = '/player/vod-redirect.php';
const MEDIA_DUB = 'https://media.example/vizer-dub-fixture.mp4';
const MEDIA_LEG = 'https://media.example/vizer-leg-fixture.mp4';
const MOVIE_ID = '1400940';
const TV_ID = '66732';

let codes = {};

test.before(async () => {
  const outDir = createTempDir('vizer-test-');
  try {
    codes.gdrive = fs.readFileSync(await buildProvider('vizer', { outDir, formatter: 'gdrive' }), 'utf8');
    codes.prism = fs.readFileSync(await buildProvider('vizer', { outDir, formatter: 'prism' }), 'utf8');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

class AppURL extends URL {
  get searchParams() {
    return new URLSearchParams(this.search);
  }
}

function makeResponse(requestUrl, result, useGetSetCookie) {
  const response = typeof result === 'string' ? { body: result } : result;
  const status = response.status === undefined ? 200 : response.status;
  const rawBody = response.body === undefined ? '' : response.body;
  const body = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  const setCookies = response.setCookies === undefined ? [] : response.setCookies;
  const headers = {
    get: (name) => (String(name).toLowerCase() === 'set-cookie' && setCookies.length > 0 ? setCookies.join(', ') : null),
  };
  if (useGetSetCookie) headers.getSetCookie = () => setCookies;
  return {
    ok: status >= 200 && status < 300,
    status,
    url: response.url === undefined ? requestUrl : response.url,
    headers,
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

function runtime(route = () => { throw new Error('fetch inesperado'); }, bundle = codes.gdrive, options = {}) {
  const calls = [];
  const errors = [];
  const warnings = [];
  const useGetSetCookie = options.useGetSetCookie !== false;
  const context = {
    module: { exports: {} },
    URL: AppURL,
    URLSearchParams,
    console: {
      error: (message) => errors.push(String(message)),
      warn: (message) => warnings.push(String(message)),
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init || {} });
      const result = await route(new AppURL(url), init || {});
      if (result instanceof Error) throw result;
      return makeResponse(String(url), result, useGetSetCookie);
    },
  };
  vm.runInNewContext(bundle, context);
  return {
    calls,
    errors,
    warnings,
    getStreams: async (...args) => JSON.parse(JSON.stringify(await context.module.exports.getStreams(...args))),
  };
}

function asResponse(value) {
  return typeof value === 'string' ? { body: value } : value;
}

function routeVizer({
  playerStatus = 200,
  cookie = true,
  playerDub = read('player-dub.html'),
  playerLeg = read('player-leg.html'),
  dub = read('sources-dub.json'),
  leg = read('sources-leg.json'),
  redirectStatus = 206,
  redirects = { 'fixture-dub-token': MEDIA_DUB, 'fixture-leg-token': MEDIA_LEG },
} = {}) {
  return async (url) => {
    if (url.pathname === PLAYER_PATH) {
      if (playerStatus !== 200) return { status: playerStatus, body: 'bloqueado' };
      const html = url.searchParams.get('audio') === 'leg' ? playerLeg : playerDub;
      return {
        body: html,
        setCookies: cookie ? ['PHPSESSID=fixture-session; Path=/; HttpOnly'] : [],
      };
    }
    if (url.pathname === SOURCES_PATH) {
      const token = url.searchParams.get('token');
      if (token === 'fixture-dub-token') return asResponse(dub);
      if (token === 'fixture-leg-token') return asResponse(leg);
      return { status: 403, body: read('sources-error.json') };
    }
    if (url.pathname === REDIRECT_PATH) {
      const token = url.searchParams.get('token');
      return { status: redirectStatus, url: redirects[token] || MEDIA_DUB, body: '' };
    }
    throw new Error(`Requisição inesperada: ${url.href}`);
  };
}

function callsOf(app) {
  return app.calls.map((call) => new AppURL(call.url));
}

function callTo(app, pathname) {
  return app.calls.find((call) => new AppURL(call.url).pathname === pathname);
}

test('carregamento CommonJS sem rede, sem timeout e com validação de entrada', async () => {
  const app = runtime();
  assert.equal(typeof app.getStreams, 'function');
  assert.equal(app.calls.length, 0);
  assert.doesNotMatch(codes.gdrive, /\basync\s+function\b|\bawait\s/);
  assert.doesNotMatch(codes.gdrive, /AbortController|Promise\.allSettled|setTimeout|setInterval|EventSource/);

  const invalid = [
    ['abc', 'movie', null, null],
    ['0', 'movie', null, null],
    ['', 'movie', null, null],
    [MOVIE_ID, 'series', null, null],
    [TV_ID, 'tv', null, 1],
    [TV_ID, 'tv', 1, 0],
    [TV_ID, 'tv', '1', 1],
    [TV_ID, 'tv', 1, 1.5],
  ];
  for (const args of invalid) assert.deepEqual(await app.getStreams(...args), []);

  assert.equal(app.calls.length, 0);
  assert.equal(app.errors.length, invalid.length);
  assert.ok(app.errors.every((log) => log.startsWith('[Vizer] Falha em ')));
  assert.match(app.errors[0], /Entrada: ID do TMDB inválido/);
  assert.match(app.errors[3], /Entrada: tipo de mídia inválido/);
  assert.match(app.errors[5], /Entrada: série sem temporada\/episódio válidos/);
});

test('filme consulta o player por ID e monta dublado e legendado', async () => {
  const app = runtime(routeVizer());
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams.length, 2);
  assert.deepEqual(streams.map((item) => item.language), ['Dublado', 'Legendado']);
  assert.deepEqual(streams.map((item) => item.url), [MEDIA_DUB, MEDIA_LEG]);
  assert.ok(streams.every((item) => item.type === 'mp4'));
  assert.ok(streams.every((item) => item.provider === 'Vizer'));
  assert.ok(streams.every((item) => item.quality === 'Desconhecida'));
  assert.ok(streams.every((item) => !('headers' in item) && !('size' in item)));
  assert.ok(streams.every((item) => !('seeders' in item) && !('peers' in item) && !('infoHash' in item)));
  assert.match(streams[0].name, /^Vizer Desconhecida\n🗣️ Dublado\n🌐 HTTP 🔍 Vizer$/);
  assert.match(streams[1].name, /^Vizer Desconhecida\n🗣️ Legendado\n🌐 HTTP 🔍 Vizer$/);

  const playerCalls = app.calls.filter((call) => new AppURL(call.url).pathname === PLAYER_PATH);
  assert.deepEqual(
    playerCalls.map((call) => call.url),
    [
      `${SITE}/player/index.php?id=${MOVIE_ID}&audio=dub`,
      `${SITE}/player/index.php?id=${MOVIE_ID}&audio=leg`,
    ],
  );
  assert.ok(playerCalls.every((call) => call.init.headers.Referer === `${SITE}/`));

  const sourcesCall = callTo(app, SOURCES_PATH);
  assert.equal(sourcesCall.url, `${SITE}/player/sources.php?token=fixture-dub-token`);
  assert.equal(sourcesCall.init.headers.Referer, `${SITE}/player/index.php?id=${MOVIE_ID}&audio=dub`);
  assert.equal(sourcesCall.init.headers.Cookie, 'PHPSESSID=fixture-session');

  const redirectCall = callTo(app, REDIRECT_PATH);
  assert.equal(redirectCall.init.headers.Range, 'bytes=0-0');
  assert.equal(redirectCall.init.redirect, 'follow');
});

test('série envia temporada e episódio ao player', async () => {
  const app = runtime(routeVizer({ leg: { status: 404, body: 'ausente' } }));
  const streams = await app.getStreams(TV_ID, 'tv', 1, 1);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams.length, 1);
  assert.equal(streams[0].language, 'Dublado');

  const playerUrls = app.calls
    .map((call) => call.url)
    .filter((url) => new AppURL(url).pathname === PLAYER_PATH);
  assert.deepEqual(playerUrls, [
    `${SITE}/player/index.php?id=${TV_ID}&audio=dub&s=1&e=1`,
    `${SITE}/player/index.php?id=${TV_ID}&audio=leg&s=1&e=1`,
  ]);
});

test('apenas dublado: legendado 404 é ausência sem aviso', async () => {
  const app = runtime(routeVizer({ leg: { status: 404, body: 'ausente' } }));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(streams.length, 1);
  assert.equal(streams[0].language, 'Dublado');
  assert.equal(app.warnings.length, 0);
  assert.equal(app.errors.length, 0);
});

test('todas as opções ausentes devolvem lista vazia sem erro', async () => {
  const notFound = routeVizer({
    dub: { status: 404, body: 'ausente' },
    leg: { status: 404, body: 'ausente' },
  });
  const app = runtime(notFound);
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.equal(app.errors.length, 0);
  assert.equal(app.warnings.length, 0);

  const empty = runtime(routeVizer({ dub: read('sources-empty.json'), leg: read('sources-empty.json') }));
  assert.deepEqual(await empty.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.equal(empty.errors.length, 0);
  assert.equal(empty.warnings.length, 0);
});

test('falha isolada de uma opção preserva a outra', async () => {
  const app = runtime(routeVizer({
    dub: { status: 403, body: read('sources-error.json') },
    leg: read('sources-leg.json'),
  }));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(streams.length, 1);
  assert.equal(streams[0].language, 'Legendado');
  assert.equal(app.errors.length, 0);
  assert.equal(app.warnings.length, 1);
  assert.match(app.warnings[0], /^\[Vizer\] Opção dub descartada: HTTP 403 em sources\.php$/);
});

test('todas as opções com falha sobem como erro agregado', async () => {
  const app = runtime(routeVizer({
    dub: { status: 403, body: read('sources-error.json') },
    leg: { status: 403, body: read('sources-error.json') },
  }));
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);

  assert.equal(app.warnings.length, 2);
  assert.equal(app.errors.length, 1);
  assert.match(app.errors[0], /^\[Vizer\] Falha em movie 1400940: Todas as opções falharam: dub: HTTP 403 em sources\.php; leg: HTTP 403 em sources\.php$/);
});

test('player bloqueado, sem token ou sem cookie falham antes das fontes', async () => {
  const blocked = runtime(routeVizer({ playerStatus: 403 }));
  assert.deepEqual(await blocked.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(blocked.errors[0], /HTTP 403 na página do player/);
  assert.equal(blocked.calls.length, 2);
  assert.ok(blocked.calls.every((call) => new AppURL(call.url).pathname === PLAYER_PATH));

  const noToken = runtime(routeVizer({
    playerDub: read('player-no-token.html'),
    playerLeg: read('player-no-token.html'),
  }));
  assert.deepEqual(await noToken.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(noToken.errors[0], /sourcesToken\) ausente/);
  assert.equal(callsOf(noToken).filter((url) => url.pathname === SOURCES_PATH).length, 0);

  const noCookie = runtime(routeVizer({ cookie: false }));
  assert.deepEqual(await noCookie.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(noCookie.errors[0], /Sessão anônima ausente/);
  assert.equal(callsOf(noCookie).filter((url) => url.pathname === SOURCES_PATH).length, 0);
});

test('sessão é lida pelo fallback de set-cookie quando getSetCookie não existe', async () => {
  const app = runtime(routeVizer({ leg: { status: 404, body: 'ausente' } }), codes.gdrive, { useGetSetCookie: false });
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(streams.length, 1);
  assert.equal(callTo(app, SOURCES_PATH).init.headers.Cookie, 'PHPSESSID=fixture-session');
});

test('MP4 direto é usado sem sonda de redirecionamento', async () => {
  const app = runtime(routeVizer({ dub: read('sources-direct.json'), leg: { status: 404, body: 'ausente' } }));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams.length, 1);
  assert.equal(streams[0].url, 'https://media.example/vizer-direct-fixture.mp4');
  assert.equal(callsOf(app).filter((url) => url.pathname === REDIRECT_PATH).length, 0);
});

test('tipo fora de video/mp4 é triagem sem aviso', async () => {
  const app = runtime(routeVizer({ dub: read('sources-dash.json'), leg: { status: 404, body: 'ausente' } }));
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.equal(app.errors.length, 0);
  assert.equal(app.warnings.length, 0);
  assert.equal(callsOf(app).filter((url) => url.pathname === REDIRECT_PATH).length, 0);
});

test('fonte malformada, URL inválida ou rótulo divergente viram falha com aviso', async () => {
  const cases = [
    { fixture: read('sources-malformed.json'), message: /file da fonte ausente/ },
    { fixture: read('sources-invalid-url.json'), message: /file da fonte não é HTTP\(S\)/ },
    { fixture: read('sources-wrong-label.json'), message: /Rótulo "VOD LEG" incompatível com o áudio dub/ },
  ];
  for (const scenario of cases) {
    const app = runtime(routeVizer({ dub: scenario.fixture, leg: { status: 404, body: 'ausente' } }));
    assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
    assert.equal(app.warnings.length, 1);
    assert.match(app.warnings[0], /^\[Vizer\] Opção dub descartada: /);
    assert.equal(app.errors.length, 1);
    assert.match(app.errors[0], scenario.message);
  }
});

test('redirecionamento fora de 200/206 e URL final inválida falham', async () => {
  const forbidden = runtime(routeVizer({
    dub: read('sources-dub.json'),
    leg: { status: 404, body: 'ausente' },
    redirectStatus: 403,
  }));
  assert.deepEqual(await forbidden.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(forbidden.errors[0], /Redirecionamento do MP4 respondeu HTTP 403/);

  const invalidUrl = runtime(routeVizer({
    dub: read('sources-dub.json'),
    leg: { status: 404, body: 'ausente' },
    redirects: { 'fixture-dub-token': 'javascript:alert(1)' },
  }));
  assert.deepEqual(await invalidUrl.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(invalidUrl.errors[0], /URL final do MP4 não é HTTP\(S\)/);
});

test('URL final repetida vira um único stream', async () => {
  const app = runtime(routeVizer({
    dub: read('sources-duplicate.json'),
    leg: { status: 404, body: 'ausente' },
  }));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(streams.length, 1);
  assert.equal(streams[0].url, MEDIA_DUB);
});

test('legenda preenchida entra e legenda inválida é ignorada sem perder o vídeo', async () => {
  const withSubtitle = runtime(routeVizer({
    dub: read('sources-subtitle.json'),
    leg: { status: 404, body: 'ausente' },
  }));
  const streams = await withSubtitle.getStreams(MOVIE_ID, 'movie', null, null);
  assert.equal(streams[0].subtitles.length, 1);
  assert.deepEqual(streams[0].subtitles[0], {
    url: 'https://subs.example/vizer-fixture.vtt',
    language: 'Português',
  });

  const invalidSubtitle = runtime(routeVizer({
    dub: read('sources-invalid-subtitle.json'),
    leg: { status: 404, body: 'ausente' },
  }));
  const invalidStreams = await invalidSubtitle.getStreams(MOVIE_ID, 'movie', null, null);
  assert.equal(invalidStreams.length, 1);
  assert.equal(invalidStreams[0].subtitles, undefined);
  assert.equal(invalidSubtitle.errors.length, 0);
  assert.equal(invalidSubtitle.warnings.length, 1);
  assert.match(invalidSubtitle.warnings[0], /legenda inválida ignorada/);
});

test('formato Prism é montado pelo formatador e a ordem é por qualidade', async () => {
  const app = runtime(routeVizer(), codes.prism);
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(streams.length, 2);
  assert.match(streams[0].name, /^❓ Desconhecida\n🗣️ Dublado\n🌐 HTTP\n📡 Vizer$/);
  assert.match(streams[0].title, /🗣️ Dublado/);
});

test('logs e fixtures não expõem token, cookie ou URL de mídia', async () => {
  const scenarios = [
    runtime(routeVizer({ dub: { status: 403, body: read('sources-error.json') } })),
    runtime(routeVizer({ cookie: false })),
    runtime(routeVizer({ playerStatus: 403 })),
    runtime(routeVizer({
      dub: read('sources-dub.json'),
      leg: { status: 404, body: 'ausente' },
      redirectStatus: 403,
    })),
  ];
  for (const app of scenarios) await app.getStreams(MOVIE_ID, 'movie', null, null);

  const logs = scenarios.flatMap((app) => app.errors.concat(app.warnings)).join('\n');
  assert.doesNotMatch(logs, /fixture-dub-token|fixture-leg-token|PHPSESSID|media\.example|vod-redirect/);

  const fixtures = fs.readdirSync(FIXTURES).map((name) => read(name)).join('\n');
  assert.doesNotMatch(fixtures, /X-Amz-|Signature|PHPSESSID=(?!fixture-session)|https:\/\/r2\./);
});
