const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildProvider } = require('../build.js');
const { createTempDir } = require('./support/temp-dir');

const BASE = 'https://cineveo.cfd';
const MIRROR = 'https://www.pobreflixfree.homes';
const MOVIE_ID = '502356';
const MIRROR_MOVIE_ID = '605';
const SERIES_ID = '1396';
const MIXED_ID = '96162';

const codes = {};
let code;
test.before(async () => {
  const outDir = createTempDir('cineveo-test-');
  try {
    for (const formatter of ['gdrive', 'prism']) {
      codes[formatter] = fs.readFileSync(await buildProvider('cineveo', { outDir, formatter }), 'utf8');
    }
    code = codes.gdrive;
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

function runtime(route = () => { throw new Error('fetch inesperado'); }, bundle = code) {
  const calls = [];
  const logs = [];
  const context = {
    module: { exports: {} },
    URL, URLSearchParams, Uint8Array, DataView, ArrayBuffer,
    console: {
      error: (message) => logs.push({ level: 'error', message: String(message) }),
      warn: (message) => logs.push({ level: 'warn', message: String(message) }),
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      const result = await route(new URL(url), init);
      if (result instanceof Error) throw result;
      const status = result.status === undefined ? 200 : result.status;
      const text = typeof result === 'string' ? result : typeof result.text === 'string' ? result.text : '';
      const headers = result.headers || {};
      return {
        ok: status >= 200 && status < 300,
        status,
        url: result.url || String(url),
        headers: { get: (name) => headers[name.toLowerCase()] ?? null },
        text: async () => text,
      };
    },
  };
  vm.runInNewContext(bundle, context);
  return {
    context, calls, logs,
    getStreams: async (...args) => JSON.parse(JSON.stringify(await context.module.exports.getStreams(...args))),
  };
}

const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures/cineveo', name), 'utf8');
const messages = (app, level) => app.logs.filter((entry) => entry.level === level).map((entry) => entry.message);
const json = (value) => ({ text: JSON.stringify(value), headers: { 'content-type': 'application/json; charset=utf-8' } });
const jsonText = (text) => ({ text, headers: { 'content-type': 'application/json; charset=utf-8' } });
const html = (text) => ({ text, headers: { 'content-type': 'text/html; charset=utf-8' } });
const episodeHtml = (data) => `<html><body><script id="initialEpisodeData" type="application/json">${JSON.stringify(data)}</script></body></html>`;

function library(url) {
  if (url.pathname === '/api') {
    const action = url.searchParams.get('action');
    const type = url.searchParams.get('type');
    const id = url.searchParams.get('id');
    if (action === 'details' && type === 'movie' && id === MOVIE_ID) return jsonText(fixture('movie.json'));
    if (action === 'details' && type === 'series' && id === SERIES_ID) return jsonText(fixture('series-breaking-bad.json'));
    if (action === 'details' && type === 'series' && id === MIXED_ID) return jsonText(fixture('series-itaewon.json'));
    if (action === 'details') return { status: 404, ...html(fixture('404.html')) };
  }
  if (url.pathname === '/series/breaking-bad-3m68r-t1-ep1.html') return html(fixture('episode-breaking-bad.html'));
  if (url.pathname === '/series/itaewon-class-legendado-t1-ep1.html') return html(fixture('episode-itaewon.html'));
  throw new Error(`Requisição inesperada: ${url.href}`);
}

const isHost = (url, base) => url.origin === new URL(base).origin;

function mirrorLibrary(url) {
  if (url.pathname === '/api') {
    const action = url.searchParams.get('action');
    const type = url.searchParams.get('type');
    const id = url.searchParams.get('id');
    if (action === 'details' && type === 'movie' && id === MIRROR_MOVIE_ID) return jsonText(fixture('mirror-movie.json'));
    if (action === 'details' && type === 'series' && id === SERIES_ID) return jsonText(fixture('series-breaking-bad.json'));
    if (action === 'episodeDetails' && id === SERIES_ID) return jsonText(fixture('mirror-episode.json'));
    if (action === 'details' || action === 'episodeDetails') return { status: 404, ...html(fixture('404.html')) };
  }
  throw new Error(`Requisição inesperada no espelho: ${url.href}`);
}

function failingPrincipal(handler) {
  return (url) => (isHost(url, BASE) ? { status: 500, text: 'erro' } : handler(url));
}

function movieServer(overrides = {}) {
  return {
    id: 'server-1',
    name: 'Servidor 1',
    quality: '720p',
    url: 'https://media.example/video.mp4',
    type: 'mp4',
    audio: 'dub',
    ...overrides,
  };
}

function movieDetail(servers, overrides = {}) {
  return {
    type: 'movie',
    item: {
      id: 550,
      tmdb_id: 550,
      slug: 'clube-da-luta',
      type: 'movie',
      name: 'Clube da Luta',
      year: '1999',
    },
    servers,
    ...overrides,
  };
}

function seriesDetail(overrides = {}) {
  return {
    type: 'series',
    item: {
      id: 1396,
      tmdb_id: 1396,
      slug: 'breaking-bad-3m68r',
      type: 'series',
      name: 'Breaking Bad',
      year: '2008',
    },
    episodes: [{ id: 943931, tmdb_id: 1396, season: 1, episode: 1, title: 'Piloto', available: true }],
    ...overrides,
  };
}

test('carregamento CommonJS sem rede e entrada inválida antes de qualquer requisição', async () => {
  const app = runtime();
  assert.equal(typeof app.context.module.exports.getStreams, 'function');
  assert.equal(app.calls.length, 0);
  assert.doesNotMatch(code, /\basync\s+function\b|\bawait\s/);
  assert.doesNotMatch(code, /AbortController|Promise\.allSettled|setTimeout|SCRAPER_SETTINGS/);

  const invalid = [
    ['tt1', 'movie', null, null],
    ['502356', 'series', null, null],
    ['502356', 'tv', null, null],
    ['502356', 'tv', 0, 1],
    ['502356', 'tv', 1, 0],
    ['502356', 'tv', 1.5, 1],
    ['502356', 'tv', '1', '2'],
  ];
  for (const args of invalid) {
    assert.deepEqual(await app.getStreams(...args), []);
  }
  assert.equal(app.calls.length, 0);
  const errors = messages(app, 'error');
  assert.equal(errors.length, invalid.length);
  assert.ok(errors.every((log) => /^\[Cineveo\] Entrada:/.test(log)));
});

test('filme lê os grupos dublado e legendado e mantém a URL publicada', async () => {
  const app = runtime(library);
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);
  assert.equal(messages(app, 'error').length, 0, messages(app, 'error').join('\n'));
  assert.equal(messages(app, 'warn').length, 0, messages(app, 'warn').join('\n'));
  assert.deepEqual(streams.map((stream) => [stream.quality, stream.language]), [
    ['1080p', 'Dublado'],
    ['1080p', 'Legendado'],
    ['720p', 'Dublado'],
    ['720p', 'Legendado'],
  ]);
  assert.deepEqual(streams.map((stream) => stream.type), ['mp4', 'mp4', 'mp4', 'mp4']);
  assert.equal(streams[0].url, 'https://media.example/cineveo/super-mario-bros-o-filme-dublado-1080p.mp4');
  assert.equal(streams[2].url, `${BASE}/api/vod-resolve?token=EXAMPLE_TOKEN_DUB`);
  for (const stream of streams) {
    assert.match(stream.name, /^Cineveo \d{3,4}p\n🗣️ (Dublado|Legendado)\n🌐 HTTP$/);
    assert.match(stream.title, /^🗣️ (Dublado|Legendado)\n🌐 HTTP$/);
    assert.ok(!('provider' in stream));
    assert.ok(!('headers' in stream));
    assert.ok(!('size' in stream));
    assert.ok(!('subtitles' in stream));
    assert.ok(!('format' in stream));
  }
  assert.equal(app.calls.length, 1);
  assert.match(app.calls[0].url, /action=details&type=movie&id=502356/);
});

test('formatador recebe título, ano e coordenada da série', async () => {
  const app = runtime(library, codes.prism);
  const movie = await app.getStreams(MOVIE_ID, 'movie', null, null);
  assert.equal(movie[0].name, '🚀 FHD 1080p\n🎬 Super Mario Bros. O Filme (2023)\n🗣️ Dublado\n🌐 HTTP');
  assert.equal(movie[0].title, '🎬 Super Mario Bros. O Filme (2023)\n🗣️ Dublado\n🌐 HTTP\n🔍Cineveo');

  const episode = await app.getStreams(SERIES_ID, 'tv', 1, 1);
  assert.equal(episode[0].name, '🚀 FHD 1080p\n🎬 Breaking Bad (2008) T01E01\n🗣️ Dublado\n🌐 HTTP');
  assert.equal(episode[0].title, '🎬 Breaking Bad (2008) T01E01\n🗣️ Dublado\n🌐 HTTP\n🔍Cineveo');
});

test('qualidade usa o anúncio do servidor e cai em Desconhecida sem resolução', async () => {
  const detail = movieDetail({
    dub: [
      movieServer({ name: 'Servidor 1', quality: '1080p' }),
      movieServer({ name: 'Player Principal', quality: 'HD', url: 'https://media.example/video-2.mp4' }),
      movieServer({ name: 'Servidor sem rótulo', quality: '', url: 'https://media.example/video-3.mp4' }),
      movieServer({ name: 'Servidor sem rótulo 2', quality: 'Original', url: 'https://media.example/video-4.mp4' }),
    ],
  });
  const app = runtime(() => json(detail));
  const streams = await app.getStreams('550', 'movie', null, null);
  assert.deepEqual(streams.map((stream) => stream.quality), ['1080p', '720p', 'Desconhecida', 'Desconhecida']);
  assert.equal(messages(app, 'warn').length, 0);
});

test('filme usa download quando falta url e resolve caminho relativo contra a fonte', async () => {
  const detail = movieDetail({
    dub: [{
      id: 's1',
      name: 'Player',
      quality: '720p',
      type: 'mp4',
      audio: 'dub',
      download: '/api?action=episodeDownload&episode_id=1&audio=dub&server=s1',
    }],
  });
  const app = runtime(() => json(detail));
  const [stream] = await app.getStreams('550', 'movie', null, null);
  assert.equal(stream.url, `${BASE}/api?action=episodeDownload&episode_id=1&audio=dub&server=s1`);
});

test('servidor sem endereço falha isolado e a opção válida continua', async () => {
  const detail = movieDetail({
    dub: [
      { id: 'broken', name: 'Quebrado', quality: '1080p', type: 'mp4', audio: 'dub' },
      movieServer({ name: 'Válido' }),
    ],
  });
  const app = runtime(() => json(detail));
  const streams = await app.getStreams('550', 'movie', null, null);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].url, 'https://media.example/video.mp4');
  assert.equal(messages(app, 'error').length, 0);
  assert.deepEqual(messages(app, 'warn'), [
    '[Cineveo] Opção dub: Quebrado descartada: servidor sem "url" nem "download"',
  ]);
});

test('todas as opções falham e o erro agregado sobe para a fronteira', async () => {
  const detail = movieDetail({
    dub: [
      { id: 'a', name: 'Quebrado 1', quality: '1080p', type: 'mp4', audio: 'dub' },
      { id: 'b', name: 'Quebrado 2', quality: '720p', type: 'mp4', audio: 'dub' },
    ],
  });
  const app = runtime(() => json(detail));
  assert.deepEqual(await app.getStreams('550', 'movie', null, null), []);
  assert.equal(messages(app, 'warn').length, 4);
  assert.deepEqual(messages(app, 'error'), [
    '[Cineveo] Bases: Base principal: Todas as opções falharam: [dub: Quebrado 1: servidor sem "url" nem "download"; dub: Quebrado 2: servidor sem "url" nem "download"]; base secundária: Todas as opções falharam: [dub: Quebrado 1: servidor sem "url" nem "download"; dub: Quebrado 2: servidor sem "url" nem "download"]',
  ]);
});

test('detalhe sem servidores é ausência sem erro', async () => {
  for (const servers of [{}, { dub: [], leg: [] }, undefined, null]) {
    const app = runtime(() => json(movieDetail(servers)));
    assert.deepEqual(await app.getStreams('550', 'movie', null, null), []);
    assert.equal(app.logs.length, 0, `${JSON.stringify(servers)}: ${app.logs.map((entry) => entry.message).join(' | ')}`);
  }
});

test('404 documentado é ausência; 404 sem o corpo e JSON inválido são falhas', async () => {
  const documented = runtime(library);
  assert.deepEqual(await documented.getStreams('99999999', 'movie', null, null), []);
  assert.equal(documented.logs.length, 0);

  const unexpected = runtime(() => ({ status: 404, ...html('<html><title>Not Found</title></html>') }));
  assert.deepEqual(await unexpected.getStreams('550', 'movie', null, null), []);
  assert.equal(
    messages(unexpected, 'error')[0],
    '[Cineveo] Bases: Base principal: HTTP 404 em [url]; base secundária: HTTP 404 em [url]',
  );

  const invalid = runtime(() => jsonText('<!doctype html>'));
  assert.deepEqual(await invalid.getStreams('550', 'movie', null, null), []);
  assert.match(
    messages(invalid, 'error')[0],
    /^\[Cineveo\] Bases: Base principal: Resposta não é JSON válido em \[url\]/,
  );

  const serverError = runtime(() => ({ status: 500, text: 'erro' }));
  assert.deepEqual(await serverError.getStreams('550', 'movie', null, null), []);
  assert.equal(
    messages(serverError, 'error')[0],
    '[Cineveo] Bases: Base principal: HTTP 500 em [url]; base secundária: HTTP 500 em [url]',
  );
});

test('tipo ou identificador divergente é falha de estrutura', async () => {
  const detail = movieDetail({});
  const wrongType = runtime(() => json({ ...detail, type: 'series' }));
  assert.deepEqual(await wrongType.getStreams('550', 'movie', null, null), []);
  assert.equal(
    messages(wrongType, 'error')[0],
    '[Cineveo] Bases: Base principal: Tipo divergente em [url]: esperado "movie", recebido "series"; base secundária: Tipo divergente em [url]: esperado "movie", recebido "series"',
  );

  const wrongId = runtime(() => json({ ...detail, item: { ...detail.item, tmdb_id: 551 } }));
  assert.deepEqual(await wrongId.getStreams('550', 'movie', null, null), []);
  assert.equal(
    messages(wrongId, 'error')[0],
    '[Cineveo] Bases: Base principal: tmdb_id divergente em [url]: esperado 550, recebido 551; base secundária: tmdb_id divergente em [url]: esperado 550, recebido 551',
  );
});

test('série lê o episódio disponível e monta os streams da página', async () => {
  const app = runtime(library);
  const streams = await app.getStreams(SERIES_ID, 'tv', 1, 1);
  assert.equal(messages(app, 'error').length, 0, messages(app, 'error').join('\n'));
  assert.equal(messages(app, 'warn').length, 0, messages(app, 'warn').join('\n'));
  assert.equal(streams.length, 3);
  assert.deepEqual(streams.map((stream) => stream.quality), ['1080p', '720p', '720p']);
  assert.ok(streams.every((stream) => stream.language === 'Dublado'));
  assert.equal(
    streams[0].url,
    `${BASE}/api?action=episodeDownload&episode_id=943931&audio=dub&server=2f16de71dc455b283ba5dbe7ab27e0fe`,
  );
  assert.equal(app.calls.length, 2);
  assert.match(app.calls[0].url, /action=details&type=series&id=1396/);
  assert.equal(app.calls[1].url, `${BASE}/series/breaking-bad-3m68r-t1-ep1.html`);
});

test('série mistura dublado e legendado e deduplica mesma URL e idioma', async () => {
  const app = runtime(library);
  const streams = await app.getStreams(MIXED_ID, 'tv', 1, 1);
  assert.equal(messages(app, 'error').length, 0, messages(app, 'error').join('\n'));
  assert.equal(streams.length, 4);
  assert.deepEqual(streams.map((stream) => [stream.quality, stream.language]), [
    ['1080p', 'Legendado'],
    ['720p', 'Dublado'],
    ['720p', 'Dublado'],
    ['720p', 'Legendado'],
  ]);
  assert.equal(new Set(streams.map((stream) => stream.url)).size, 4);
  const repeated = `${BASE}/api?action=episodeDownload&episode_id=1491293&audio=leg&server=8cfbce7a5fa5766e8c7665ef204f975a`;
  assert.equal(streams.filter((stream) => stream.url === repeated).length, 1);
});

test('mesma URL em áudios diferentes permanece e grupo desconhecido vira Idioma Desconhecido', async () => {
  const shared = 'https://media.example/video-compartilhado.mp4';
  const detail = movieDetail({
    dub: [movieServer({ name: 'Dublado', url: shared })],
    leg: [movieServer({ name: 'Legendado', url: shared })],
    audio: [movieServer({ name: 'Outro grupo', url: shared })],
  });
  const app = runtime(() => json(detail));
  const streams = await app.getStreams('550', 'movie', null, null);
  assert.deepEqual(streams.map((stream) => stream.language), ['Dublado', 'Legendado', 'Idioma Desconhecido']);
  assert.ok(streams.every((stream) => stream.url === shared));
  assert.equal(messages(app, 'error').length, 0);
  assert.equal(messages(app, 'warn').length, 0);
});

test('episódio não listado ou indisponível é ausência sem abrir página inventada', async () => {
  const app = runtime(library);
  assert.deepEqual(await app.getStreams(SERIES_ID, 'tv', 2, 9), []);
  assert.equal(app.calls.length, 1);
  assert.equal(app.logs.length, 0);

  const unavailableDetail = seriesDetail({
    episodes: [{ id: 943931, tmdb_id: 1396, season: 1, episode: 1, title: 'Piloto', available: false }],
  });
  const unavailable = runtime(() => json(unavailableDetail));
  assert.deepEqual(await unavailable.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(unavailable.calls.length, 1);
  assert.equal(unavailable.logs.length, 0);
});

test('página sem bloco é falha; coordenada divergente é ausência; série divergente é falha', async () => {
  const missing = runtime((url) => {
    if (url.pathname === '/api') return jsonText(fixture('series-breaking-bad.json'));
    return html('<html><body>sem dados</body></html>');
  });
  assert.deepEqual(await missing.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(
    messages(missing, 'error')[0],
    '[Cineveo] Bases: Base principal: Bloco "initialEpisodeData" ausente em [url]; base secundária: Série ausente em [url]',
  );

  const divergent = runtime((url) => {
    if (url.pathname === '/api') return jsonText(fixture('series-breaking-bad.json'));
    return html(episodeHtml({
      type: 'series',
      series: { tmdb_id: 1396 },
      episode: { season: 1, episode: 2 },
      servers: { dub: [], leg: [] },
    }));
  });
  assert.deepEqual(await divergent.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(divergent.logs.length, 0);

  const otherSeries = runtime((url) => {
    if (url.pathname === '/api') return jsonText(fixture('series-breaking-bad.json'));
    return html(episodeHtml({
      type: 'series',
      series: { tmdb_id: 999 },
      episode: { season: 1, episode: 1 },
      servers: { dub: [], leg: [] },
    }));
  });
  assert.deepEqual(await otherSeries.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(
    messages(otherSeries, 'error')[0],
    '[Cineveo] Bases: Base principal: tmdb_id divergente em [url]: esperado 1396, recebido 999; base secundária: Série ausente em [url]',
  );
});

test('tipo não suportado é triagem com aviso e não derruba as demais opções', async () => {
  const detail = movieDetail({
    dub: [
      movieServer({ name: 'MKV', type: 'mkv' }),
      movieServer({ name: 'MP4', url: 'https://media.example/video.mp4' }),
    ],
  });
  const app = runtime(() => json(detail));
  const streams = await app.getStreams('550', 'movie', null, null);
  assert.equal(streams.length, 1);
  assert.equal(messages(app, 'error').length, 0);
  assert.match(messages(app, 'warn')[0], /descartada por triagem: tipo "mkv" não suportado/);

  const onlyTriage = runtime(() => json(movieDetail({
    dub: [movieServer({ name: 'MKV', type: 'mkv' })],
  })));
  assert.deepEqual(await onlyTriage.getStreams('550', 'movie', null, null), []);
  assert.equal(messages(onlyTriage, 'warn').length, 1);
  assert.equal(messages(onlyTriage, 'error').length, 0);
});

test('estrutura inesperada na fonte é falha explícita', async () => {
  const badServers = runtime(() => json(movieDetail([])));
  assert.deepEqual(await badServers.getStreams('550', 'movie', null, null), []);
  assert.equal(
    messages(badServers, 'error')[0],
    '[Cineveo] Bases: Base principal: Campo "servers" inválido: esperado objeto; base secundária: Campo "servers" inválido: esperado objeto',
  );

  const badGroup = runtime(() => json(movieDetail({ dub: 'servidor' })));
  assert.deepEqual(await badGroup.getStreams('550', 'movie', null, null), []);
  assert.match(messages(badGroup, 'error')[0], /^\[Cineveo\] Bases: Base principal: Grupo de áudio "dub" inválido/);

  const badEpisodes = runtime(() => json(seriesDetail({ episodes: undefined })));
  assert.deepEqual(await badEpisodes.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.match(messages(badEpisodes, 'error')[0], /^\[Cineveo\] Bases: Base principal: Campo "episodes" ausente ou inválido/);
});

test('falha da base principal consulta o espelho de filme e registra a causa saneada', async () => {
  const app = runtime(failingPrincipal(mirrorLibrary));
  const streams = await app.getStreams(MIRROR_MOVIE_ID, 'movie', null, null);
  assert.equal(messages(app, 'error').length, 0, messages(app, 'error').join('\n'));
  assert.deepEqual(streams.map((stream) => [stream.quality, stream.language]), [
    ['1080p', 'Dublado'],
    ['1080p', 'Legendado'],
  ]);
  assert.deepEqual(streams.map((stream) => stream.url), [
    'https://media.example/pobreflixfree/matrix-revolutions-dublado-1080p.mp4',
    'https://media.example/pobreflixfree/matrix-revolutions-legendado-1080p.mp4',
  ]);
  assert.deepEqual(app.calls.map((call) => new URL(call.url).host), ['cineveo.cfd', 'www.pobreflixfree.homes']);
  assert.equal(app.calls[1].url, `${MIRROR}/api?action=details&type=movie&id=${MIRROR_MOVIE_ID}`);
  assert.deepEqual(messages(app, 'warn'), ['[Cineveo] Base principal descartada: HTTP 500 em [url]']);
  assert.doesNotMatch(messages(app, 'warn')[0], /https?:\/\/|token=/i);
});

test('série do espelho usa episodeDetails e resolve download relativo contra o espelho', async () => {
  const app = runtime(failingPrincipal(mirrorLibrary));
  const streams = await app.getStreams(SERIES_ID, 'tv', 1, 1);
  assert.equal(messages(app, 'error').length, 0, messages(app, 'error').join('\n'));
  assert.deepEqual(streams.map((stream) => [stream.quality, stream.language]), [
    ['1080p', 'Dublado'],
    ['720p', 'Legendado'],
  ]);
  assert.deepEqual(streams.map((stream) => stream.url), [
    `${MIRROR}/api?action=episodeDownload&episode_id=943931&audio=dub&server=mirror`,
    'https://media.example/pobreflixfree/breaking-bad-s01e01-legendado-720p.mp4',
  ]);
  assert.deepEqual(app.calls.map((call) => new URL(call.url).host), [
    'cineveo.cfd',
    'www.pobreflixfree.homes',
    'www.pobreflixfree.homes',
  ]);
  assert.equal(app.calls[2].url, `${MIRROR}/api?action=episodeDetails&id=${SERIES_ID}&season=1&episode=1`);
  assert.equal(messages(app, 'warn').length, 1);
});

test('episodeDetails sem servidores ou com 404 documentado é ausência no espelho', async () => {
  const empty = runtime(failingPrincipal((url) => {
    if (url.searchParams.get('action') === 'details') return jsonText(fixture('series-breaking-bad.json'));
    return json({
      type: 'series',
      series: { tmdb_id: 1396 },
      episode: { season: 1, episode: 1 },
      servers: {},
    });
  }));
  assert.deepEqual(await empty.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(messages(empty, 'error').length, 0);
  assert.deepEqual(messages(empty, 'warn'), ['[Cineveo] Base principal descartada: HTTP 500 em [url]']);

  const missing = runtime(failingPrincipal((url) => {
    if (url.searchParams.get('action') === 'details') return jsonText(fixture('series-breaking-bad.json'));
    return { status: 404, ...html(fixture('404.html')) };
  }));
  assert.deepEqual(await missing.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(messages(missing, 'error').length, 0);
  assert.deepEqual(messages(missing, 'warn'), ['[Cineveo] Base principal descartada: HTTP 500 em [url]']);
});

test('episodeDetails com estrutura incompleta falha a base; coordenada divergente é ausência', async () => {
  const payload = () => JSON.parse(fixture('mirror-episode.json'));
  const route = (respond) => failingPrincipal((url) => {
    if (url.searchParams.get('action') === 'details') return jsonText(fixture('series-breaking-bad.json'));
    return respond();
  });

  const cases = [
    ['série ausente', (data) => { delete data.series; }, /Série ausente em \[url\]/],
    ['episódio ausente', (data) => { delete data.episode; }, /Episódio ausente em \[url\]/],
    ['tipo divergente', (data) => { data.type = 'movie'; }, /Tipo divergente em \[url\]: esperado "series", recebido "movie"/],
    ['identidade divergente', (data) => { data.series.tmdb_id = 999; }, /tmdb_id divergente em \[url\]: esperado 1396, recebido 999/],
    ['coordenada ilegível', (data) => { data.episode.season = '1'; }, /Coordenada inválida em \[url\]/],
  ];
  for (const [label, mutate, expected] of cases) {
    const data = payload();
    mutate(data);
    const app = runtime(route(() => json(data)));
    assert.deepEqual(await app.getStreams(SERIES_ID, 'tv', 1, 1), [], label);
    const errors = messages(app, 'error');
    assert.equal(errors.length, 1, label);
    assert.match(errors[0], /^\[Cineveo\] Bases: Base principal: HTTP 500 em \[url\]; base secundária: /, label);
    assert.match(errors[0], expected, label);
  }

  const invalid = runtime(route(() => ({ text: '<!doctype html>', headers: { 'content-type': 'application/json' } })));
  assert.deepEqual(await invalid.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.match(messages(invalid, 'error')[0], /base secundária: Resposta não é JSON válido em \[url\]/);

  const divergent = payload();
  divergent.episode.season = 2;
  const app = runtime(route(() => json(divergent)));
  assert.deepEqual(await app.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.equal(messages(app, 'error').length, 0);
  assert.equal(messages(app, 'warn').length, 1);
});

test('sucesso ou ausência da base principal não consulta o espelho', async () => {
  const success = runtime(library);
  const streams = await success.getStreams(MOVIE_ID, 'movie', null, null);
  assert.ok(streams.length > 0);
  assert.deepEqual(success.calls.map((call) => new URL(call.url).host), ['cineveo.cfd']);

  const absent = runtime(library);
  assert.deepEqual(await absent.getStreams('99999999', 'movie', null, null), []);
  assert.deepEqual(absent.calls.map((call) => new URL(call.url).host), ['cineveo.cfd']);
  assert.equal(absent.logs.length, 0);
});

test('todas as opções da base principal em falha consultam o espelho', async () => {
  const detail = movieDetail({
    dub: [{ id: 'broken', name: 'Quebrado', quality: '1080p', type: 'mp4', audio: 'dub' }],
  });
  detail.item.tmdb_id = Number(MIRROR_MOVIE_ID);
  const app = runtime((url) => (isHost(url, BASE) ? json(detail) : mirrorLibrary(url)));
  const streams = await app.getStreams(MIRROR_MOVIE_ID, 'movie', null, null);
  assert.equal(streams.length, 2);
  assert.equal(messages(app, 'error').length, 0);
  assert.deepEqual(messages(app, 'warn'), [
    '[Cineveo] Opção dub: Quebrado descartada: servidor sem "url" nem "download"',
    '[Cineveo] Base principal descartada: Todas as opções falharam: [dub: Quebrado: servidor sem "url" nem "download"]',
  ]);
});

test('falha das duas bases sobe o erro agregado com a causa de cada uma', async () => {
  const app = runtime((url) => ({ status: isHost(url, BASE) ? 500 : 503, text: 'erro' }));
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.deepEqual(messages(app, 'error'), [
    '[Cineveo] Bases: Base principal: HTTP 500 em [url]; base secundária: HTTP 503 em [url]',
  ]);
});

test('origem final externa ou sem HTTPS é falha da base', async () => {
  const api = runtime((url) => {
    if (isHost(url, BASE)) return { ...jsonText(fixture('mirror-movie.json')), url: 'https://external.example/api' };
    return { status: 503, text: 'erro' };
  });
  assert.deepEqual(await api.getStreams(MIRROR_MOVIE_ID, 'movie', null, null), []);
  assert.deepEqual(messages(api, 'error'), [
    '[Cineveo] Bases: Base principal: Detalhe: origem final fora da base aprovada em [url] (esperado [url]); base secundária: HTTP 503 em [url]',
  ]);

  const insecure = runtime((url) => {
    if (isHost(url, BASE)) {
      return { ...jsonText(fixture('mirror-movie.json')), url: url.href.replace(/^https:/, 'http:') };
    }
    return { status: 503, text: 'erro' };
  });
  assert.deepEqual(await insecure.getStreams(MIRROR_MOVIE_ID, 'movie', null, null), []);
  assert.match(messages(insecure, 'error')[0], /Base principal: Detalhe: origem final fora da base aprovada/);

  const page = runtime((url) => {
    if (isHost(url, BASE)) {
      if (url.pathname === '/api') return jsonText(fixture('series-breaking-bad.json'));
      return { ...html(fixture('episode-breaking-bad.html')), url: 'https://external.example/ep' };
    }
    return { status: 503, text: 'erro' };
  });
  assert.deepEqual(await page.getStreams(SERIES_ID, 'tv', 1, 1), []);
  assert.match(messages(page, 'error')[0], /Base principal: Episódio: origem final fora da base aprovada/);
});
