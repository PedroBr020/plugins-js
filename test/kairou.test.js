const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildProvider } = require('../build.js');
const { createTempDir } = require('./support/temp-dir');

const FIXTURES = path.join(__dirname, 'fixtures', 'kairou');
const read = (name) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');
const readJson = (name) => JSON.parse(read(name));

const tmdbMovie = readJson('tmdb-movie.json');
const tmdbTv = readJson('tmdb-tv.json');
const tmdbAnime = readJson('tmdb-anime.json');
const tmdbMovie4k = readJson('tmdb-movie-4k.json');

const MOVIE_ID = '550';
const TV_ID = '1396';
const ANIME_ID = '85937';
const MOVIE_4K_ID = '438631';

let codes = {};

test.before(async () => {
  const outDir = createTempDir('kairou-test-');
  try {
    codes.gdrive = fs.readFileSync(await buildProvider('kairou', { outDir, formatter: 'gdrive' }), 'utf8');
    codes.prism = fs.readFileSync(await buildProvider('kairou', { outDir, formatter: 'prism' }), 'utf8');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

class AppURL extends URL {
  get searchParams() {
    return new URLSearchParams(this.search);
  }
}

function runtime(route = () => { throw new Error('fetch inesperado'); }, bundle = codes.gdrive) {
  const calls = [];
  const errors = [];
  const warnings = [];
  const context = {
    module: { exports: {} },
    URL: AppURL,
    URLSearchParams,
    TMDB_API_KEY: 'chave-ficticia',
    console: {
      error: (message) => errors.push(String(message)),
      warn: (message) => warnings.push(String(message)),
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init || {} });
      const result = await route(new AppURL(url), init || {});
      if (result instanceof Error) throw result;
      const text = typeof result === 'string'
        ? result
        : typeof result.body === 'string'
          ? result.body
          : JSON.stringify(result.body);
      const status = result.status || 200;
      return {
        ok: status >= 200 && status < 300,
        status,
        url: result.url || String(url),
        text: async () => text,
        json: async () => JSON.parse(text),
      };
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
  if (value === undefined) throw new Error('resposta indefinida');
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object' && ('status' in value || 'body' in value)) return value;
  return { body: value };
}

function routeWith(extractResponse) {
  return async (url) => {
    if (url.hostname === 'api.themoviedb.org') {
      if (url.pathname === `/3/movie/${MOVIE_ID}`) return asResponse(tmdbMovie);
      if (url.pathname === `/3/movie/${MOVIE_4K_ID}`) return asResponse(tmdbMovie4k);
      if (url.pathname === `/3/tv/${TV_ID}`) return asResponse(tmdbTv);
      if (url.pathname === `/3/tv/${ANIME_ID}`) return asResponse(tmdbAnime);
      throw new Error(`TMDB inesperado: ${url.pathname}`);
    }
    if (url.hostname === 'www.kairou.space' && url.pathname === '/api/extract') {
      return asResponse(typeof extractResponse === 'function' ? extractResponse(url) : extractResponse);
    }
    throw new Error(`Requisição inesperada: ${url.href}`);
  };
}

function extractCalls(calls) {
  return calls.filter((call) => new URL(call.url).pathname === '/api/extract');
}

function option(overrides = {}) {
  const id = overrides.id || 'source-1';
  return {
    id,
    provider: 'iara',
    serverLabel: 'Servidor 1',
    kind: 'hls',
    resolution: '1080p',
    height: 1080,
    audioTracks: [{ label: 'Português (Brasil)', language: 'pt-BR' }],
    subtitles: [],
    url: `/api/proxy?url=${encodeURIComponent(`https://cdn.exemplo.com/${id}.m3u8`)}`,
    ...overrides,
  };
}

test('carregamento CommonJS sem rede, sem timeout e com validação de entrada', async () => {
  const app = runtime();
  assert.equal(typeof app.getStreams, 'function');
  assert.equal(app.calls.length, 0);
  assert.doesNotMatch(codes.gdrive, /\basync\s+function\b|\bawait\s/);
  assert.doesNotMatch(codes.gdrive, /AbortController|Promise\.allSettled|setTimeout|setInterval|EventSource/);

  const invalid = [
    ['abc', 'movie', null, null],
    ['550', 'series', null, null],
    [TV_ID, 'tv', null, 1],
    [TV_ID, 'tv', 1, 0],
    [TV_ID, 'tv', '1', 1],
    [TV_ID, 'tv', 1, 1.5],
    [ANIME_ID, 'tv', null, null],
  ];
  for (const args of invalid) assert.deepEqual(await app.getStreams(...args), []);

  assert.equal(app.calls.length, 0);
  assert.equal(app.errors.length, invalid.length);
  assert.ok(app.errors.every((log) => log.startsWith('[Kairou] Falha em ')));
  assert.match(app.errors[0], /ID do TMDB inválido/);
  assert.match(app.errors[1], /Tipo de mídia inválido/);
});

test('filme consulta a extração por GET e monta os streams', async () => {
  const app = runtime(routeWith(readJson('movie.json')));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams.length, 2);
  assert.deepEqual(streams.map((item) => item.quality), ['1080p', '1080p']);
  assert.deepEqual(streams.map((item) => item.language), ['Dublado', 'Legendado']);
  assert.deepEqual(streams.map((item) => item.type), ['hls', 'hls']);
  assert.deepEqual(streams.map((item) => item.provider), ['Iara · PT-BR Dub', 'Polaris (1080p)']);
  assert.ok(streams.every((item) => !('headers' in item)));

  assert.equal(streams[0].url, 'https://www.kairou.space/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fiara-550-movie.m3u8&referer=https%3A%2F%2Fplayer.exemplo.com%2F');
  assert.equal(streams[1].url, 'https://www.kairou.space/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fpolaris-550-0-0.m3u8&referer=https%3A%2F%2Fplayer.exemplo.com%2F');
  assert.equal(streams[0].name, 'Kairou 1080p\n🗣️ Dublado\n🌐 HTTP 🔍 Iara · PT-BR Dub');
  assert.equal(streams[0].title, '🗣️ Dublado\n🌐 HTTP 🔍 Iara · PT-BR Dub');

  const calls = extractCalls(app.calls);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://www.kairou.space/api/extract?type=movie&tmdbId=550&imdbId=tt0137523');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.body, undefined);
  assert.equal(calls[0].init.headers['Content-Type'], undefined);
});

test('episódio envia a query com temporada e episódio e usa formato Prism', async () => {
  const app = runtime(routeWith(readJson('episode.json')));
  const streams = await app.getStreams(TV_ID, 'tv', 1, 1);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams.length, 3);
  assert.deepEqual(streams.map((item) => item.quality), ['1080p', '1080p', 'Desconhecida']);
  assert.deepEqual(streams.map((item) => item.language), ['Dublado', 'Legendado', 'Dublado']);
  assert.deepEqual(streams.map((item) => item.type), ['hls', 'hls', 'mp4']);

  assert.equal(
    extractCalls(app.calls)[0].url,
    'https://www.kairou.space/api/extract?type=tv&tmdbId=1396&season=1&episode=1&imdbId=tt0903747',
  );

  const prism = runtime(routeWith(readJson('episode.json')), codes.prism);
  const prismStreams = await prism.getStreams(TV_ID, 'tv', 1, 1);
  assert.match(prismStreams[0].title, /^🎬 Breaking Bad \(2008\) T01E01/);
});

test('anime usa a mesma consulta GET, sem campo de corpo específico', async () => {
  const app = runtime(routeWith(readJson('episode.json')));
  const streams = await app.getStreams(ANIME_ID, 'tv', 1, 1);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(streams.length, 3);
  assert.equal(
    extractCalls(app.calls)[0].url,
    'https://www.kairou.space/api/extract?type=tv&tmdbId=85937&season=1&episode=1&imdbId=tt9335498',
  );
});

test('ausência reconhecida devolve lista vazia sem erro', async () => {
  const app = runtime(routeWith({ ok: true, sources: [], subtitles: [] }));
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.equal(app.errors.length, 0);
  assert.equal(app.warnings.length, 0);
  assert.equal(extractCalls(app.calls).length, 1);
});

test('falha HTTP, JSON inválido, recusa e estrutura inesperada sobem até getStreams', async () => {
  const failure = runtime(routeWith({ status: 503, body: 'indisponível' }));
  assert.deepEqual(await failure.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(failure.errors[0], /^\[Kairou\] Falha em movie 550: HTTP 503/);

  const notFound = runtime(routeWith({ status: 404, body: 'Error' }));
  assert.deepEqual(await notFound.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(notFound.errors[0], /^\[Kairou\] Falha em movie 550: HTTP 404/);

  const malformed = runtime(routeWith(read('malformed.json')));
  assert.deepEqual(await malformed.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(malformed.errors[0], /Resposta não é JSON válido/);

  const refused = runtime(routeWith({ ok: false, error: 'Título não encontrado no catálogo' }));
  assert.deepEqual(await refused.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(refused.errors[0], /Extração recusada pela fonte: Título não encontrado no catálogo/);

  const missing = runtime(routeWith({ ok: true }));
  assert.deepEqual(await missing.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(missing.errors[0], /sem "sources" como lista/);

  const notObject = runtime(routeWith({ body: '"texto"' }));
  assert.deepEqual(await notObject.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(notObject.errors[0], /Resposta da extração não é objeto/);

  const badSubtitles = runtime(routeWith({ ok: true, sources: [], subtitles: {} }));
  assert.deepEqual(await badSubtitles.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.match(badSubtitles.errors[0], /"subtitles" fora do formato de lista/);
});

test('4K é descartado por triagem', async () => {
  const response = {
    ok: true,
    sources: [
      option({ id: 'height-4k', serverLabel: '4K por altura', height: 2160, resolution: '1080p' }),
      option({ id: 'label-4k', serverLabel: '4K por rótulo', height: 0, resolution: '4K' }),
      option({ id: 'full-hd', serverLabel: 'Full HD', height: 1080, resolution: '1080p' }),
    ],
    subtitles: [],
  };
  const app = runtime(routeWith(response));
  const streams = await app.getStreams(MOVIE_4K_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.deepEqual(streams.map((item) => item.quality), ['1080p']);
  assert.equal(streams[0].provider, 'Full HD');

  const only4k = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'only-4k', height: 2160 })],
    subtitles: [],
  }));
  assert.deepEqual(await only4k.getStreams(MOVIE_4K_ID, 'movie', null, null), []);
  assert.equal(only4k.errors.length, 0);
  assert.equal(only4k.warnings.length, 0);
});

test('opção inválida é isolada, duplicata mantém a primeira e aviso usa o rótulo', async () => {
  const response = {
    ok: true,
    sources: [
      option({ id: 'mixed-1', serverLabel: 'Servidor 1', resolution: '1080p' }),
      option({ id: 'mixed-2', serverLabel: 'Servidor 2', resolution: '720p', url: '/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fmixed-2.m3u8' }),
      option({ id: 'mixed-bad', serverLabel: 'Servidor 3', url: 'javascript:alert(1)' }),
      option({ id: 'mixed-dup', serverLabel: 'Servidor 4', url: '/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fmixed-1.m3u8' }),
    ],
    subtitles: [],
  };
  const app = runtime(routeWith(response));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.deepEqual(streams.map((item) => item.quality), ['1080p', '720p']);
  assert.equal(streams.length, 2);
  assert.equal(app.warnings.length, 1);
  assert.match(app.warnings[0], /^\[Kairou\] Opção Servidor 3 descartada: URL de mídia não é HTTP\(S\)/);
});

test('todas as opções inválidas sobem como erro agregado', async () => {
  const response = {
    ok: true,
    sources: [
      option({ id: 'bad-scheme', serverLabel: 'Ruim 1', url: 'javascript:alert(1)' }),
      option({ id: 'missing-url', serverLabel: 'Ruim 2', url: '' }),
    ],
    subtitles: [],
  };
  const app = runtime(routeWith(response));
  assert.deepEqual(await app.getStreams(MOVIE_ID, 'movie', null, null), []);
  assert.equal(app.warnings.length, 2);
  assert.equal(app.errors.length, 1);
  assert.match(app.errors[0], /^\[Kairou\] Falha em movie 550: Todas as opções falharam: \[/);
  assert.match(app.errors[0], /Ruim 1: URL de mídia não é HTTP\(S\)/);
  assert.match(app.errors[0], /Ruim 2: URL de mídia ausente/);
});

test('qualidade vem de resolution, height ou descoberta local; tipo vem de kind', async () => {
  const response = {
    ok: true,
    sources: [
      option({ id: 'resolution', resolution: '720p HD', height: 0 }),
      option({ id: 'height', resolution: 'Auto', height: 480 }),
      option({ id: 'auto-com-resolucao', resolution: 'Auto', height: 0, url: '/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fvideo-720p.mp4' }),
      option({ id: 'auto-sem-resolucao', resolution: 'Auto', height: 0, url: '/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fvideo.mp4' }),
      option({ id: 'uppercase', kind: 'MP4', audioTracks: [] }),
      option({ id: 'unknown-kind', kind: 'mpegts', audioTracks: [] }),
      option({ id: 'missing-kind', kind: undefined, audioTracks: [] }),
    ],
    subtitles: [],
  };
  const app = runtime(routeWith(response));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.deepEqual(streams.map((item) => item.quality), ['1080p', '720p', '720p', '480p', 'Desconhecida']);
  assert.equal(streams[0].type, 'mp4');
  assert.ok(streams.slice(1).every((item) => item.type === 'hls'));
});

test('idioma usa áudio PT e legenda em português', async () => {
  const ptBr = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'ptbr', audioTracks: [{ label: 'Português (Brasil)', language: 'pt-BR' }] })],
    subtitles: [],
  }));
  assert.equal((await ptBr.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Dublado');

  const genericPt = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'pt', audioTracks: [{ label: 'Português', language: 'pt' }] })],
    subtitles: [],
  }));
  assert.equal((await genericPt.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Dublado');

  const ptPt = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'ptpt', audioTracks: [{ label: 'Português (Portugal)', language: 'pt-PT' }] })],
    subtitles: [],
  }));
  assert.equal((await ptPt.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Dublado (Não PT-BR?)');

  const foreign = option({ id: 'foreign', audioTracks: [{ label: 'Original', language: 'en' }] });

  const subtitled = runtime(routeWith({
    ok: true,
    sources: [foreign],
    subtitles: [{ id: 'pt-sub', lang: 'pt-BR', label: 'Português', url: '/api/subtitle?url=https%3A%2F%2Fsubs.exemplo.com%2Fpt.srt' }],
  }));
  assert.equal((await subtitled.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Legendado');

  const gringo = runtime(routeWith({ ok: true, sources: [foreign], subtitles: [] }));
  assert.equal((await gringo.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Gringo');

  const noAudioWithSubtitle = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'no-audio', audioTracks: [] })],
    subtitles: [{ id: 'pt-sub', lang: 'pt', label: 'Português', url: '/api/subtitle?url=https%3A%2F%2Fsubs.exemplo.com%2Fpt.srt' }],
  }));
  assert.equal((await noAudioWithSubtitle.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Legendado');

  const noAudio = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'no-audio', audioTracks: [] })],
    subtitles: [],
  }));
  assert.equal((await noAudio.getStreams(MOVIE_ID, 'movie', null, null))[0].language, 'Gringo');
});

test('legendas do topo são resolvidas, deduplicadas e inválidas são omitidas', async () => {
  const response = {
    ok: true,
    sources: [
      option({
        id: 'sub-1',
        serverLabel: 'Servidor 1',
        audioTracks: [{ label: 'Original', language: 'en' }],
      }),
    ],
    subtitles: [
      { id: 'subtitle-1', label: 'Português (Brasil)', lang: 'pt-BR', url: '/api/subtitle/subtitle-1.vtt' },
      { id: 'subtitle-2', label: 'English', lang: 'en', trackUrl: '/api/subtitle/subtitle-2.vtt' },
      { id: 'subtitle-2-dup', label: 'English duplicada', lang: 'en', trackUrl: '/api/subtitle/subtitle-2.vtt' },
      { id: 'subtitle-bad', label: 'Inválida', lang: 'en', trackUrl: 'javascript:alert(1)' },
      { id: 'subtitle-no-url', label: 'Sem URL', lang: 'pt-BR' },
      { id: 'subtitle-pb', label: 'Brazilian', lang: 'pb', url: '/api/subtitle/subtitle-pb.vtt' },
    ],
  };
  const app = runtime(routeWith(response));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams[0].language, 'Legendado');
  assert.equal(streams[0].subtitles.length, 3);
  assert.deepEqual(streams[0].subtitles.map((item) => item.language), ['Português (Brasil)', 'English', 'Português (Brasil)']);
  assert.deepEqual(streams[0].subtitles.map((item) => item.name), ['Português (Brasil)', 'English', 'Brazilian']);
  assert.equal(streams[0].subtitles[0].url, 'https://www.kairou.space/api/subtitle/subtitle-1.vtt');
  assert.equal(streams[0].subtitles[1].url, 'https://www.kairou.space/api/subtitle/subtitle-2.vtt');
});

test('legendas da própria opção vencem as do topo e legenda inválida não descarta o vídeo', async () => {
  const response = {
    ok: true,
    sources: [
      option({
        id: 'own-subs',
        serverLabel: 'Com legendas próprias',
        audioTracks: [{ label: 'Original', language: 'en' }],
        subtitles: [
          { id: 'own-pt', label: 'Português', lang: 'pt', url: '/api/subtitle/own-pt.vtt' },
          { id: 'own-bad', label: 'Inválida', lang: 'pt', url: 'javascript:alert(1)' },
        ],
      }),
      option({
        id: 'empty-own-subs',
        serverLabel: 'Sem legendas próprias',
        audioTracks: [{ label: 'Original', language: 'en' }],
        subtitles: [],
      }),
    ],
    subtitles: [{ id: 'top-en', label: 'English', lang: 'en', url: '/api/subtitle/top-en.vtt' }],
  };
  const app = runtime(routeWith(response));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);

  assert.equal(app.errors.length, 0, app.errors.join('\n'));
  assert.equal(app.warnings.length, 0, app.warnings.join('\n'));
  assert.equal(streams[0].language, 'Legendado');
  assert.deepEqual(streams[0].subtitles.map((item) => item.url), ['https://www.kairou.space/api/subtitle/own-pt.vtt']);
  assert.equal(streams[1].language, 'Gringo');
  assert.deepEqual(streams[1].subtitles.map((item) => item.language), ['English']);
});

test('rótulo do servidor cai para provider quando serverLabel está ausente', async () => {
  const app = runtime(routeWith({
    ok: true,
    sources: [option({ id: 'no-label', serverLabel: undefined, provider: 'coruja' })],
    subtitles: [],
  }));
  const streams = await app.getStreams(MOVIE_ID, 'movie', null, null);
  assert.equal(streams[0].provider, 'coruja');
});
