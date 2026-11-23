const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildProvider } = require('../build.js');
const { createTempDir } = require('./support/temp-dir');

const FIXTURES = path.join(__dirname, 'fixtures', 'torrentio');
const HASH_MOVIE_PT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const HASH_MOVIE_4K = 'cccccccccccccccccccccccccccccccccccccccc';
const HASH_SERIES_SINGLE = 'dddddddddddddddddddddddddddddddddddddddd';
const HASH_SERIES_PACK = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const HASH_DUPLICATE = 'ffffffffffffffffffffffffffffffffffffffff';

const TMDB_MOVIE = {
  title: 'Matrix',
  original_title: 'The Matrix',
  release_date: '1999-03-31',
  external_ids: { imdb_id: 'tt0133093' },
  alternative_titles: { titles: [] },
  original_language: 'en',
  genres: [],
  origin_country: ['US'],
};

const TMDB_TV = {
  name: 'The Last of Us',
  original_name: 'The Last of Us',
  first_air_date: '2023-01-15',
  external_ids: { imdb_id: 'tt3581920' },
  alternative_titles: { results: [] },
  seasons: [
    { season_number: 1, episode_count: 9, name: 'Temporada 1', air_date: '2023-01-15' },
    { season_number: 2, episode_count: 7, name: 'Temporada 2', air_date: '2025-04-13' },
  ],
  original_language: 'en',
  genres: [],
  origin_country: ['US'],
};

const codes = {};
let code;
test.before(async () => {
  const outDir = createTempDir('torrentio-test-');
  try {
    for (const formatter of ['gdrive', 'prism']) {
      codes[formatter] = fs.readFileSync(await buildProvider('torrentio', { outDir, formatter }), 'utf8');
    }
    code = codes.gdrive;
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));
}

function hash(number) {
  return number.toString(16).padStart(40, '0');
}

function streamItem({
  infoHash,
  release,
  filename = `${release}.mkv`,
  seeders = 1,
  size = '1.0 GB',
  tracker = 'ExampleTracker',
  language = '',
  sources = ['tracker:udp://tracker.example.org:1337/announce'],
  fileIdx,
}) {
  const title = [release, filename, `👤 ${seeders} 💾 ${size} ⚙️ ${tracker}`, language]
    .filter((line) => line !== '')
    .join('\n');
  const item = { name: 'Torrentio', title, infoHash, behaviorHints: { filename }, sources };
  if (fileIdx !== undefined) item.fileIdx = fileIdx;
  return item;
}

function handler({
  movie = TMDB_MOVIE,
  tv = TMDB_TV,
  source,
  sourceStatus,
  sourceBody,
  error,
} = {}) {
  return (url) => {
    if (url.hostname === 'api.themoviedb.org') {
      if (error) throw new Error(error);
      return { body: url.pathname.startsWith('/3/tv/') ? tv : movie };
    }
    if (url.hostname === 'torrentio.strem.fun') {
      if (sourceStatus !== undefined) return { status: sourceStatus, body: sourceBody === undefined ? 'erro' : sourceBody };
      return { body: sourceBody === undefined ? source : sourceBody };
    }
    throw new Error(`URL inesperada: ${url}`);
  };
}

function runtime(route, options = {}) {
  const bundle = options.bundle || code;
  const apiKey = options.apiKey !== undefined ? options.apiKey : 'chave-secreta-tmdb-123';
  const calls = [];
  const logs = { log: [], warn: [], error: [] };
  const context = {
    module: { exports: {} },
    TMDB_API_KEY: apiKey,
    SCRAPER_ID: options.scraperId,
    URL,
    URLSearchParams,
    console: {
      log: (message) => logs.log.push(String(message)),
      warn: (message) => logs.warn.push(String(message)),
      error: (message) => logs.error.push(String(message)),
    },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      const result = await route(new URL(url), init || {});
      if (result instanceof Error) throw result;
      const status = result.status || 200;
      const text = typeof result.body === 'string' ? result.body : JSON.stringify(result.body);
      return {
        ok: status >= 200 && status < 300,
        status,
        url: String(url),
        text: async () => text,
        json: async () => JSON.parse(text),
      };
    },
  };
  vm.runInNewContext(bundle, context, { filename: 'torrentio.js' });
  return {
    calls,
    logs,
    getStreams: async (...args) => JSON.parse(JSON.stringify(await context.module.exports.getStreams(...args))),
  };
}

test('1.2 valida a entrada antes de qualquer requisição', async () => {
  const runner = runtime(() => {
    throw new Error('fetch não deve ser chamado');
  });

  const invalid = [
    ['', 'movie', null, null],
    ['abc', 'movie', null, null],
    ['0', 'movie', null, null],
    ['603', 'anime', null, null],
    ['100088', 'tv', 0, 1],
    ['100088', 'tv', 1, 0],
    ['100088', 'tv', null, 1],
  ];
  for (const args of invalid) {
    assert.deepEqual(await runner.getStreams(...args), []);
    assert.match(runner.logs.error.at(-1), /^\[Torrentio\]/);
  }
  assert.equal(runner.calls.length, 0);

  const noKey = runtime(() => {
    throw new Error('fetch não deve ser chamado sem TMDB_API_KEY');
  }, { apiKey: '' });
  assert.deepEqual(await noKey.getStreams('603', 'movie', null, null), []);
  assert.equal(noKey.calls.length, 0);
  assert.match(noKey.logs.error[0], /TMDB_API_KEY indisponível/);
});

test('2.1 consulta por IMDb, com limit=500|sort=seeders e rotas de filme e série', async () => {
  const movieCalls = [];
  const movieRunner = runtime((url) => {
    if (url.hostname === 'api.themoviedb.org') return { body: TMDB_MOVIE };
    movieCalls.push(String(url));
    return { body: fixture('empty.json') };
  });
  assert.deepEqual(await movieRunner.getStreams('603', 'movie', null, null), []);
  assert.equal(movieCalls.length, 1);
  assert.equal(
    movieCalls[0],
    'https://torrentio.strem.fun/limit=500|sort=seeders/stream/movie/tt0133093.json',
  );

  const seriesCalls = [];
  const seriesRunner = runtime((url) => {
    if (url.hostname === 'api.themoviedb.org') return { body: TMDB_TV };
    seriesCalls.push(String(url));
    return { body: fixture('empty.json') };
  });
  assert.deepEqual(await seriesRunner.getStreams('100088', 'tv', 2, 3), []);
  assert.equal(
    seriesCalls[0],
    'https://torrentio.strem.fun/limit=500|sort=seeders/stream/series/tt3581920:2:3.json',
  );
});

test('2.1 TMDB sem IMDb devolve ausência sem consultar o Torrentio', async () => {
  const runner = runtime(handler({ movie: { ...TMDB_MOVIE, external_ids: { imdb_id: null } } }));
  assert.deepEqual(await runner.getStreams('603', 'movie', null, null), []);
  assert.equal(runner.calls.filter((call) => call.url.includes('torrentio')).length, 0);
  assert.equal(runner.logs.error.length, 0);
});

test('2.1 falha HTTP, JSON inválido, streams ausente ou fora de array sobe até getStreams', async () => {
  const cases = [
    { sourceStatus: 503 },
    { sourceBody: '<html>erro gateway</html>' },
    { sourceBody: { cacheMaxAge: 0 } },
    { sourceBody: { streams: {} } },
  ];
  for (const options of cases) {
    const runner = runtime(handler(options));
    assert.deepEqual(await runner.getStreams('603', 'movie', null, null), []);
    assert.equal(runner.logs.error.length, 1, JSON.stringify(options));
    assert.match(runner.logs.error[0], /^\[Torrentio\]/);
  }

  const empty = runtime(handler({ source: fixture('empty.json') }));
  assert.deepEqual(await empty.getStreams('603', 'movie', null, null), []);
  assert.equal(empty.logs.error.length, 0);
  assert.equal(empty.logs.warn.length, 0);
});

test('2.2, 2.3, 3.1 e 4.3 leem o filme, montam o magnet e formatam o stream', async () => {
  const runner = runtime(handler({ source: fixture('movie.json') }));
  const streams = await runner.getStreams('603', 'movie', null, null);

  assert.equal(streams.length, 2, '4K inglês + 1080p português');
  assert.deepEqual(streams.map((stream) => stream.quality), ['4K', '1080p']);
  assert.equal(runner.calls.filter((call) => call.url.includes('itorrents')).length, 0);

  const fourK = streams[0];
  const magnet = new URL(fourK.url);
  assert.equal(fourK.infoHash, HASH_MOVIE_4K);
  assert.equal(fourK.type, 'magnet');
  assert.equal(fourK.provider, 'ExampleTracker');
  assert.equal(fourK.seeders, 100);
  assert.equal(fourK.size, '18.4 GB');
  assert.equal(fourK.language, 'Gringo');
  assert.equal(magnet.searchParams.get('xt'), `urn:btih:${HASH_MOVIE_4K}`);
  assert.equal(magnet.searchParams.get('dn'), 'The.Matrix.1999.2160p.UHD.HDR10.DV.BluRay.x265-GROUP[GROUP]');
  assert.equal(magnet.searchParams.get('xl'), '19756849561');
  assert.deepEqual(magnet.searchParams.getAll('tr'), ['udp://tracker.example.org:1337/announce']);
  assert.ok(!('headers' in fourK));
  assert.ok(!('subtitles' in fourK));
  assert.ok(!('peers' in fourK));
  assert.equal(fourK.format, undefined);
  assert.match(fourK.name, /^Torrentio 4K/);
  assert.ok(fourK.title.includes('🎞️ HEVC'));
  assert.ok(fourK.title.includes('📺 DV | HDR10'));
  assert.ok(fourK.title.includes('🏷️ GROUP'));
  assert.ok(fourK.title.includes('🎥 ExampleTracker'));

  const fullHd = streams[1];
  assert.equal(fullHd.infoHash, HASH_MOVIE_PT);
  assert.equal(fullHd.type, 'magnet');
  assert.equal(fullHd.provider, 'ExampleTracker');
  assert.equal(fullHd.seeders, 30);
  assert.equal(fullHd.size, '2.5 GB');
  assert.equal(fullHd.language, 'Dublado');
  assert.equal(new URL(fullHd.url).searchParams.get('xl'), '2684354560');
  assert.match(fullHd.name, /^Torrentio 1080p/);
  assert.ok(fullHd.title.includes('🗣️ Dublado'));

  const prism = runtime(handler({ source: fixture('movie.json') }), { bundle: codes.prism });
  const prismStreams = await prism.getStreams('603', 'movie', null, null);
  assert.match(prismStreams[0].name, /^🔥4K UHD\n🎬 Matrix \(1999\)/);
  assert.ok(prismStreams[0].title.includes('🔍Torrentio'));
});

test('2.3 lê linha completa, linha parcial e item sem metadados', async () => {
  const source = {
    streams: [
      streamItem({
        infoHash: hash(31),
        release: 'Movie.1999.1080p-GROUP',
        seeders: 9,
        size: '2.0 GB',
        tracker: 'FullTracker',
        language: 'Dublado / 🇧🇷',
      }),
      {
        name: 'Torrentio',
        title: 'Movie.1999.720p-GROUP\n👤 5 💾 1.0 GB\nDublado / 🇧🇷',
        infoHash: hash(32),
        behaviorHints: { filename: 'Movie.1999.720p-GROUP.mkv' },
        sources: [],
      },
      {
        name: 'Torrentio',
        title: 'Movie.1999.480p-GROUP\nDublado / 🇧🇷',
        infoHash: hash(33),
        behaviorHints: { filename: 'Movie.1999.480p-GROUP.mkv' },
        sources: [],
      },
    ],
  };
  const runner = runtime(handler({ source }));
  const streams = await runner.getStreams('603', 'movie', null, null);
  assert.deepEqual(streams.map((stream) => stream.quality), ['1080p', '720p', '480p']);

  const [complete, partial, none] = streams;
  assert.equal(complete.seeders, 9);
  assert.equal(complete.size, '2.0 GB');
  assert.equal(complete.provider, 'FullTracker');
  assert.equal(new URL(complete.url).searchParams.get('xl'), '2147483648');

  assert.equal(partial.seeders, 5);
  assert.equal(partial.size, '1.0 GB');
  assert.equal(partial.provider, undefined);
  assert.equal(new URL(partial.url).searchParams.get('xl'), '1073741824');
  assert.ok(new URL(partial.url).searchParams.getAll('tr').length > 0);

  assert.equal(none.seeders, undefined);
  assert.equal(none.size, undefined);
  assert.equal(none.provider, undefined);
  assert.equal(new URL(none.url).searchParams.get('xl'), null);
  assert.ok(new URL(none.url).searchParams.getAll('tr').length > 0);
});

test('3.1 usa trackers públicos de reserva quando a fonte não traz tr', async () => {
  const source = {
    streams: [
      streamItem({
        infoHash: hash(1),
        release: 'The.Matrix.1999.1080p.BluRay.x264-GROUP',
        language: 'Dublado / 🇧🇷',
        sources: [],
      }),
    ],
  };
  const runner = runtime(handler({ source }));
  const [stream] = await runner.getStreams('603', 'movie', null, null);

  const trackers = new URL(stream.url).searchParams.getAll('tr');
  assert.ok(trackers.length > 0);
  assert.ok(trackers.some((tracker) => tracker.includes('tracker.opentrackr.org')));
});

test('3.2 série: episódio avulso e pacote usam o fileIdx confirmado pelo filename', async () => {
  const single = runtime(handler({ source: fixture('series-single.json') }));
  const singleStreams = await single.getStreams('100088', 'tv', 1, 1);
  assert.equal(singleStreams.length, 1);
  assert.equal(singleStreams[0].url, `torrent://${HASH_SERIES_SINGLE}/0`);
  assert.equal(singleStreams[0].infoHash, HASH_SERIES_SINGLE);
  assert.equal(singleStreams[0].type, 'torrent');
  assert.equal(singleStreams[0].language, 'Dublado');
  assert.equal(singleStreams[0].seeders, 45);
  assert.ok(singleStreams[0].title.includes('📁'));

  const singlePrism = runtime(handler({ source: fixture('series-single.json') }), { bundle: codes.prism });
  const [singlePrismStream] = await singlePrism.getStreams('100088', 'tv', 1, 1);
  assert.match(singlePrismStream.name, /T01E01/);

  for (const [episode, index] of [[1, 0], [2, 1], [3, 2]]) {
    const pack = runtime(handler({ source: fixture('series-pack.json') }));
    const streams = await pack.getStreams('100088', 'tv', 1, episode);
    assert.equal(streams.length, 1);
    assert.equal(streams[0].url, `torrent://${HASH_SERIES_PACK}/${index}`);
    assert.equal(streams[0].type, 'torrent');
    assert.equal(streams[0].size, '15.0 GB');
    assert.ok(streams[0].title.includes('15.0 GB'));
    assert.ok(streams[0].title.includes('The.Last.of.Us'));
    assert.ok(streams[0].title.includes('📁'));
    assert.equal(pack.calls.filter((call) => call.url.includes('itorrents')).length, 0);
  }
});

test('3.2 série: fileIdx ausente, nome divergente ou filename ausente descarta a opção', async () => {
  const missingIndex = {
    streams: [
      streamItem({
        infoHash: hash(2),
        release: 'The.Last.of.Us.S01.1080p',
        filename: 'The.Last.of.Us.S01E01.1080p.mkv',
        language: 'Dublado / 🇧🇷',
      }),
    ],
  };
  const runner = runtime(handler({ source: missingIndex }));
  assert.deepEqual(await runner.getStreams('100088', 'tv', 1, 1), []);
  assert.match(runner.logs.warn[0], /\[Torrentio\] Opção .* descartada/);
  assert.match(runner.logs.error[0], /Todas as opções falharam/);

  const divergent = {
    streams: [
      streamItem({
        infoHash: hash(3),
        release: 'The.Last.of.Us.S01.1080p',
        filename: 'The.Last.of.Us.S01E02.1080p.mkv',
        language: 'Dublado / 🇧🇷',
        fileIdx: 0,
      }),
    ],
  };
  const divergentRunner = runtime(handler({ source: divergent }));
  assert.deepEqual(await divergentRunner.getStreams('100088', 'tv', 1, 1), []);

  const noHints = {
    streams: [
      {
        name: 'Torrentio',
        title: 'The.Last.of.Us.S01E01.1080p.mkv\n👤 1 💾 1.0 GB ⚙️ ExampleTracker\nDublado',
        infoHash: hash(4),
        fileIdx: 0,
        sources: [],
      },
    ],
  };
  const noHintsRunner = runtime(handler({ source: noHints }));
  assert.deepEqual(await noHintsRunner.getStreams('100088', 'tv', 1, 1), []);
  assert.match(noHintsRunner.logs.error[0], /behaviorHints\.filename ausente/);
});

test('3.3 filme: coleção é triada e duplicatas por hash são mescladas com união de trackers', async () => {
  const collection = {
    streams: [
      streamItem({
        infoHash: hash(5),
        release: 'The.Matrix.Trilogia.Completa.1080p',
        language: 'Dublado / 🇧🇷',
      }),
    ],
  };
  const collectionRunner = runtime(handler({ source: collection }));
  assert.deepEqual(await collectionRunner.getStreams('603', 'movie', null, null), []);
  assert.equal(collectionRunner.logs.warn.length, 0);
  assert.match(collectionRunner.logs.log[0], /descartada por triagem: coleção de filmes/);

  const mergeRunner = runtime(handler({ source: fixture('duplicate-hash.json') }));
  const streams = await mergeRunner.getStreams('603', 'movie', null, null);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].infoHash, HASH_DUPLICATE);
  assert.equal(streams[0].seeders, 55);
  assert.equal(streams[0].provider, 'HighTracker');
  const trackers = new URL(streams[0].url).searchParams.getAll('tr');
  assert.deepEqual(trackers.sort(), [
    'udp://tracker.example.net:6969/announce',
    'udp://tracker.example.org:1337/announce',
  ]);
});

test('3.3 série mescla duplicatas pelo mesmo hash e índice', async () => {
  const source = {
    streams: [
      streamItem({
        infoHash: hash(41),
        release: 'Show.S01.1080p',
        filename: 'Show.S01E01.1080p.mkv',
        fileIdx: 0,
        seeders: 5,
        tracker: 'LowTracker',
        language: 'Dublado / 🇧🇷',
        sources: ['tracker:udp://tracker.example.org:1337/announce'],
      }),
      streamItem({
        infoHash: hash(41),
        release: 'Show.S01.1080p',
        filename: 'Show.S01E01.1080p.mkv',
        fileIdx: 0,
        seeders: 50,
        tracker: 'HighTracker',
        language: 'Dublado / 🇧🇷',
        sources: ['tracker:udp://tracker.example.net:6969/announce'],
      }),
    ],
  };
  const runner = runtime(handler({ source }));
  const streams = await runner.getStreams('100088', 'tv', 1, 1);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].url, `torrent://${hash(41)}/0`);
  assert.equal(streams[0].seeders, 50);
  assert.equal(streams[0].provider, 'HighTracker');
});

test('3.3 limita a leitura a 500 candidatos', async () => {
  const items = [];
  for (let index = 0; index < 500; index += 1) {
    items.push(streamItem({
      infoHash: hash(index + 1),
      release: `Movie.${index}.1080p.BluRay.x264-GROUP`,
      language: 'Dublado / 🇧🇷',
      seeders: index,
    }));
  }
  items.push({ infoHash: 'hash-invalido', title: 'Item além do limite', sources: [] });

  const runner = runtime(handler({ source: { streams: items } }));
  const streams = await runner.getStreams('603', 'movie', null, null);
  assert.equal(streams.length, 1);
  assert.equal(runner.logs.warn.length, 0, 'o 501º item não deve ser lido');
});

test('4.1 e 4.2 classificam o idioma e selecionam um por qualidade', async () => {
  const runner = runtime(handler({ source: fixture('language-mix.json') }));
  const streams = await runner.getStreams('603', 'movie', null, null);

  assert.deepEqual(streams.map((stream) => stream.quality), ['4K', '1440p', '1080p', '720p']);
  assert.deepEqual(streams.map((stream) => stream.language), [
    'Dublado',
    'Dublado (Não PT-BR?)',
    'Gringo',
    'Dublado (Não PT-BR?)',
  ]);
  assert.equal(streams[0].infoHash, '1111111111111111111111111111111111111111', 'duas opções PT em 4K: fica a de mais seeders');
  assert.equal(streams[0].seeders, 40);
  assert.equal(streams[2].infoHash, '4444444444444444444444444444444444444444', 'Dual Audio + inglês preenche a qualidade');
  assert.equal(streams[3].infoHash, '5555555555555555555555555555555555555555', 'flag PT vence russo e desconhecido na mesma qualidade');
});

test('4.1 reconhece dublado, legendado, flags PT e região', async () => {
  const source = {
    streams: [
      streamItem({ infoHash: hash(11), release: 'Movie.1999.2160p-GROUP', language: '🇧🇷' }),
      streamItem({ infoHash: hash(12), release: 'Movie.1999.1440p-GROUP', language: '🇵🇹' }),
      streamItem({ infoHash: hash(13), release: 'Movie.1999.1080p-GROUP', language: 'Legendado' }),
      streamItem({ infoHash: hash(14), release: 'Movie.1999.720p-GROUP', language: 'Legendado / 🇵🇹' }),
      streamItem({ infoHash: hash(15), release: 'Movie.1999.480p-GROUP', language: 'Dublado / 🇵🇹' }),
      streamItem({ infoHash: hash(16), release: 'Movie.1999.CAM-GROUP', language: 'Legendado / 🇧🇷' }),
    ],
  };
  const runner = runtime(handler({ source }));
  const streams = await runner.getStreams('603', 'movie', null, null);
  assert.deepEqual(streams.map((stream) => stream.language), [
    'Dublado',
    'Dublado (Não PT-BR?)',
    'Legendado',
    'Legendado (Não PT-BR?)',
    'Dublado (Não PT-BR?)',
    'Legendado',
  ]);
});

test('4.2 sem português nem inglês a lista fica vazia sem erro fatal', async () => {
  const source = {
    streams: [
      streamItem({ infoHash: hash(21), release: 'Movie.1999.1080p-GROUP', language: 'Russo' }),
      streamItem({ infoHash: hash(22), release: 'Movie.1999.720p-GROUP', language: 'Dual Audio' }),
      streamItem({ infoHash: hash(23), release: 'Movie.1999.480p-GROUP' }),
    ],
  };
  const runner = runtime(handler({ source }));
  assert.deepEqual(await runner.getStreams('603', 'movie', null, null), []);
  assert.equal(runner.logs.error.length, 0);
  assert.equal(runner.logs.warn.length, 0);
});

test('4.4 isola item inválido, agrega quando todos falham e não erra em streams vazio', async () => {
  const malformed = runtime(handler({ source: fixture('malformed-item.json') }));
  const valid = await malformed.getStreams('603', 'movie', null, null);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].infoHash, 'abababababababababababababababababababab');
  assert.equal(malformed.logs.warn.length, 1);
  assert.match(malformed.logs.warn[0], /infoHash inválido/);
  assert.equal(malformed.logs.error.length, 0);

  const allInvalid = {
    streams: [
      { name: 'Torrentio', title: 'X', infoHash: 'bad', sources: [] },
      { name: 'Torrentio', title: 'Y', infoHash: 'tambem-invalido', sources: [] },
    ],
  };
  const invalidRunner = runtime(handler({ source: allInvalid }));
  assert.deepEqual(await invalidRunner.getStreams('603', 'movie', null, null), []);
  assert.equal(invalidRunner.logs.warn.length, 2);
  assert.equal(invalidRunner.logs.error.length, 1);
  assert.match(invalidRunner.logs.error[0], /Todas as opções falharam/);

  const empty = runtime(handler({ source: fixture('empty.json') }));
  assert.deepEqual(await empty.getStreams('603', 'movie', null, null), []);
  assert.equal(empty.logs.error.length, 0);
  assert.equal(empty.logs.warn.length, 0);
});

test('4.4 falha fatal em getStreams registra [Torrentio] e devolve lista vazia', async () => {
  const runner = runtime(handler({ sourceStatus: 500 }));
  assert.deepEqual(await runner.getStreams('603', 'movie', null, null), []);
  assert.equal(runner.logs.error.length, 1);
  assert.match(runner.logs.error[0], /^\[Torrentio\] HTTP 500/);
});

test('6.2 logs não expõem a chave do TMDB nem o magnet completo', async () => {
  const secret = 'TMDB_SECRET_KEY_999';
  const runner = runtime(() => {
    throw new Error(`falha de rede em https://api.themoviedb.org/3/movie/603?api_key=${secret}`);
  }, { apiKey: secret });

  assert.deepEqual(await runner.getStreams('603', 'movie', null, null), []);
  const logs = [...runner.logs.log, ...runner.logs.warn, ...runner.logs.error].join('\n');
  assert.ok(!logs.includes(secret));
  assert.ok(!logs.includes('?api_key='));
  assert.ok(!logs.includes('magnet:?xt='));
});
