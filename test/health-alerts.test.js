const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { createTempDir } = require('./support/temp-dir');
const {
  ALERT_STATUS,
  caseCoordinates,
  deliverPendingAlert,
  formatAlertMessage,
  publishNtfy,
  reconcileReference,
  recordCaseOutcome,
  validateNtfyChannel,
} = require('../lib/health/alerts');
const { withTransaction } = require('../lib/health/state');
const { createHealthService } = require('../lib/health/service');

const MOVIE = { mediaType: 'movie', tmdbId: '550', season: null, episode: null };
const TV = { mediaType: 'tv', tmdbId: '46260', season: 1, episode: 1 };
const NOW = new Date('2026-11-23T12:00:00Z');
const now = () => NOW;

function tempState(t) {
  const dir = createTempDir('health-alerts-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'state');
}

function idFactory() {
  let counter = 0;
  return () => {
    counter += 1;
    return `alerta-${counter}`;
  };
}

function readOccurrence(db, providerId, reference) {
  const coordinates = caseCoordinates(reference);
  return db.prepare(`
    SELECT * FROM occurrences
    WHERE provider_id = ? AND media_type = ? AND tmdb_id = ? AND season = ? AND episode = ?
  `).get(providerId, coordinates.mediaType, coordinates.tmdbId, coordinates.season, coordinates.episode);
}

function makeService({ stateDir, ntfyChannel = 'topico-teste', publishAlert, readHealthCheck, runHealthCheck, manifest }) {
  return createHealthService({
    rootDir: path.resolve('.'),
    manifest: manifest || { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'] }] },
    stateDir,
    ntfyChannel,
    readHealthCheck: readHealthCheck || (async () => MOVIE),
    runHealthCheck: runHealthCheck || (async () => ({ result: 'Falhou', reason: 'sem stream' })),
    publishAlert: publishAlert || (async () => true),
    sanitizeText: requireOnlineSanitize(),
    now,
    alertIdFactory: idFactory(),
    logger: { error: () => {} },
  });
}

function requireOnlineSanitize() {
  return (value) => String(value ?? '')
    .replace(/\b(?:https?|magnet|torrent):\/\/[^\s"'<>]+/gi, '<url>')
    .replace(/\b(api[_-]?key|access[_-]?token|token|secret|password|authorization|cookie|signature|sig|expires|key)=([^&\s"'<>]+)/gi, '$1=<redacted>');
}

test('NTFY_CHANNEL aceita nome de tópico seguro e rejeita o restante', () => {
  assert.equal(validateNtfyChannel('nuvio-health_2026'), 'nuvio-health_2026');
  assert.equal(validateNtfyChannel('a'.repeat(64)), 'a'.repeat(64));
  for (const value of ['', 'a'.repeat(65), 'com espaço', 'com/barra', 'com.ponto', 'ação', null, undefined, 12]) {
    assert.throws(() => validateNtfyChannel(value), /NTFY_CHANNEL inválido/, String(value));
  }
});

test('coordenadas normalizam filme e série para a chave da ocorrência', () => {
  assert.deepEqual(caseCoordinates(MOVIE), { mediaType: 'movie', tmdbId: '550', season: 0, episode: 0 });
  assert.deepEqual(caseCoordinates(TV), { mediaType: 'tv', tmdbId: '46260', season: 1, episode: 1 });
  assert.throws(() => caseCoordinates(null), /referência ausente/);
  assert.throws(() => caseCoordinates({ ...MOVIE, mediaType: 'anime' }), /mediaType inválido/);
  assert.throws(() => caseCoordinates({ ...TV, season: 0 }), /temporada e episódio positivos/);
});

test('corpo do alerta informa provedor, caso, motivo, horário e identificador', () => {
  const message = formatAlertMessage({
    id: 'alerta-1',
    providerId: 'fonte-a',
    reference: { mediaType: 'tv', tmdbId: '46260', season: 1, episode: 1 },
    reason: 'sem stream',
    lastFailureAt: NOW.toISOString(),
  });
  assert.match(message, /Provedor: fonte-a/);
  assert.match(message, /Caso: tv 46260 S1E1/);
  assert.match(message, /Motivo: sem stream/);
  assert.match(message, /Horário: 2026-11-23T12:00:00.000Z/);
  assert.match(message, /Alerta: alerta-1/);
  assert.doesNotMatch(message, /topico-teste|https?:\/\//);
});

test('publicação usa HTTPS, 2xx confirma e corpo não carrega canal nem credenciais', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, text: async () => 'ok' };
  };
  const job = {
    id: 'alerta-1',
    providerId: 'fonte-a',
    reference: caseCoordinates(TV),
    reason: 'falha em <url>',
    lastFailureAt: NOW.toISOString(),
  };
  assert.equal(await publishNtfy({ channel: 'topico-teste', job, fetchImpl }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://ntfy.sh/topico-teste');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, undefined);
  assert.match(calls[0].init.body, /Alerta: alerta-1/);
  assert.doesNotMatch(calls[0].init.body, /topico-teste|token|https?:\/\//);

  assert.equal(await publishNtfy({ channel: 'topico-teste', job, fetchImpl: async () => ({ ok: false, text: async () => 'erro' }) }), false);
  assert.equal(await publishNtfy({ channel: 'topico-teste', job, fetchImpl: async () => { throw new Error('rede'); } }), false);
});

test('publicação respeita o prazo e devolve false', async () => {
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('abortado')));
  });
  const job = {
    id: 'alerta-1',
    providerId: 'fonte-a',
    reference: caseCoordinates(MOVIE),
    reason: 'sem stream',
    lastFailureAt: NOW.toISOString(),
  };
  const started = Date.now();
  assert.equal(await publishNtfy({ channel: 'topico-teste', job, fetchImpl, timeoutMs: 50 }), false);
  assert.ok(Date.now() - started < 1000);
});

test('primeira falha abre pendência e identificador; repetição confirmada não reenvia', async (t) => {
  const stateDir = tempState(t);
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    assert.deepEqual(outcome.alert, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
    assert.equal(readOccurrence(db, 'fonte-a', MOVIE).status, 'pending');
    return outcome.job;
  });
  const delivered = await deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish: async () => true, now });
  assert.deepEqual(delivered, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });

  const second = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'ainda sem stream' }, now, alertIdFactory: idFactory() });
    return outcome;
  });
  assert.deepEqual(second.alert, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  assert.equal(second.job, null);
});

test('falha sem confirmação mantém a pendência para a próxima tentativa', async (t) => {
  const stateDir = tempState(t);
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    return outcome.job;
  });
  let publishes = 0;
  const first = await deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish: async () => { publishes += 1; return false; }, now });
  assert.deepEqual(first, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
  const second = await withTransaction({ stateDir }, async (db) => readOccurrence(db, 'fonte-a', MOVIE));
  assert.equal(second.status, 'pending');

  const retryJob = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    return outcome.job;
  });
  assert.equal(retryJob.id, 'alerta-1');
  const retried = await deliverPendingAlert({ stateDir, job: retryJob, channel: 'topico-teste', publish: async () => { publishes += 1; return true; }, now });
  assert.deepEqual(retried, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  assert.equal(publishes, 2);
});

test('sucesso encerra a ocorrência sem envio e nova falha cria novo alerta', async (t) => {
  const stateDir = tempState(t);
  const nextId = idFactory();
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: nextId });
    return outcome.job;
  });
  await deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish: async () => true, now });
  const pass = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Passou' }, now, alertIdFactory: nextId });
    assert.equal(readOccurrence(db, 'fonte-a', MOVIE), undefined);
    return outcome;
  });
  assert.deepEqual(pass, { alert: null, job: null });

  const again = await withTransaction({ stateDir }, async (db) => recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: nextId }));
  assert.deepEqual(again.alert, { id: 'alerta-2', status: ALERT_STATUS.PENDING });
});

test('substituição da referência encerra a ocorrência anterior', async (t) => {
  const stateDir = tempState(t);
  const nextId = idFactory();
  await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: nextId });
    reconcileReference(db, 'fonte-a', TV);
    assert.equal(readOccurrence(db, 'fonte-a', MOVIE), undefined);
    const next = recordCaseOutcome({ db, providerId: 'fonte-a', reference: TV, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: nextId });
    assert.deepEqual(next.alert, { id: 'alerta-2', status: ALERT_STATUS.PENDING });
    return outcome;
  });
});

test('motivo persistido é sanitizado', async (t) => {
  const stateDir = tempState(t);
  const outcome = await withTransaction({ stateDir }, async (db) => recordCaseOutcome({
    db,
    providerId: 'fonte-a',
    reference: MOVIE,
    verification: { result: 'Falhou', reason: 'falha em https://cdn.example/v.m3u8?token=segredo' },
    now,
    alertIdFactory: idFactory(),
    sanitizeText: requireOnlineSanitize(),
  }));
  assert.doesNotMatch(outcome.job.reason, /cdn\.example|segredo/);
  const row = await withTransaction({ stateDir }, async (db) => readOccurrence(db, 'fonte-a', MOVIE));
  assert.doesNotMatch(row.reason, /cdn\.example|segredo/);
});

test('entrega relê a ocorrência e ignora pendência obsoleta', async (t) => {
  const stateDir = tempState(t);
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    return outcome.job;
  });
  await withTransaction({ stateDir }, async (db) => {
    reconcileReference(db, 'fonte-a', TV);
  });
  let publishes = 0;
  const delivered = await deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish: async () => { publishes += 1; return true; }, now });
  assert.deepEqual(delivered, { id: 'alerta-1', status: ALERT_STATUS.ENDED });
  assert.equal(publishes, 0);
});

test('entregas concorrentes publicam uma única vez', async (t) => {
  const stateDir = tempState(t);
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    return outcome.job;
  });
  let publishes = 0;
  const publish = async () => {
    publishes += 1;
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    return true;
  };
  const [first, second] = await Promise.all([
    deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish, now, waitMs: 5000 }),
    deliverPendingAlert({ stateDir, job, channel: 'topico-teste', publish, now, waitMs: 5000 }),
  ]);
  assert.equal(publishes, 1);
  assert.deepEqual([first.status, second.status], [ALERT_STATUS.CONFIRMED, ALERT_STATUS.CONFIRMED]);
});

test('alerta é persistido antes do POST', async (t) => {
  const stateDir = tempState(t);
  const job = await withTransaction({ stateDir }, async (db) => {
    const outcome = recordCaseOutcome({ db, providerId: 'fonte-a', reference: MOVIE, verification: { result: 'Falhou', reason: 'sem stream' }, now, alertIdFactory: idFactory() });
    return outcome.job;
  });
  let observed = null;
  await deliverPendingAlert({
    stateDir,
    job,
    channel: 'topico-teste',
    publish: async () => {
      const db = new DatabaseSync(path.join(stateDir, 'providers-health.sqlite'));
      try {
        observed = db.prepare('SELECT status, alert_id FROM occurrences WHERE provider_id = ?').get('fonte-a');
      } finally {
        db.close();
      }
      return true;
    },
    now,
  });
  assert.equal(observed.status, 'pending');
  assert.equal(observed.alert_id, 'alerta-1');
});

test('serviço suprime repetição confirmada após reinício', async (t) => {
  const stateDir = tempState(t);
  const publishes = [];
  const first = makeService({
    stateDir,
    publishAlert: async (options) => { publishes.push(options); return true; },
  });
  const firstTurn = await first.runTurn();
  assert.deepEqual(firstTurn.body.alert, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  assert.equal(publishes.length, 1);

  const restarted = makeService({
    stateDir,
    publishAlert: async (options) => { publishes.push(options); return true; },
  });
  const secondTurn = await restarted.runTurn();
  assert.deepEqual(secondTurn.body.alert, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  assert.equal(publishes.length, 1);
});

test('serviço tenta novamente a pendência e encerra no sucesso', async (t) => {
  const stateDir = tempState(t);
  let publishAttempts = 0;
  const service = makeService({
    stateDir,
    publishAlert: async () => {
      publishAttempts += 1;
      return false;
    },
  });
  const first = await service.runTurn();
  assert.deepEqual(first.body.alert, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
  const second = await service.runTurn();
  assert.deepEqual(second.body.alert, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
  assert.equal(publishAttempts, 2);

  const recovery = makeService({
    stateDir,
    runHealthCheck: async () => ({ result: 'Passou', reason: null }),
    publishAlert: async () => {
      publishAttempts += 1;
      return true;
    },
  });
  const third = await recovery.runTurn();
  assert.equal(third.body.alert, null);
  assert.equal(publishAttempts, 2);
});

test('falha com envio pendente avança a rotação e tenta de novo ao voltar ao provedor', async (t) => {
  const stateDir = tempState(t);
  const publishes = [];
  const service = makeService({
    stateDir,
    manifest: { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'] }, { id: 'fonte-b', supportedTypes: ['movie'] }] },
    runHealthCheck: async ({ providerId }) => ({
      result: providerId === 'fonte-a' ? 'Falhou' : 'Passou',
      reason: providerId === 'fonte-a' ? 'sem stream' : null,
    }),
    publishAlert: async ({ job }) => {
      publishes.push(job.providerId);
      return false;
    },
  });
  const first = await service.runTurn();
  const second = await service.runTurn();
  const third = await service.runTurn();
  assert.equal(first.body.provider, 'fonte-a');
  assert.deepEqual(first.body.alert, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
  assert.equal(second.body.provider, 'fonte-b');
  assert.equal(second.body.result, 'Passou');
  assert.equal(third.body.provider, 'fonte-a');
  assert.deepEqual(third.body.alert, { id: 'alerta-1', status: ALERT_STATUS.PENDING });
  assert.deepEqual(publishes, ['fonte-a', 'fonte-a']);
});

test('resolução antes da nova tentativa descarta a pendência sem envio', async (t) => {
  const stateDir = tempState(t);
  const service = makeService({ stateDir, publishAlert: async () => false });
  await service.runTurn();
  let publishes = 0;
  const recovery = makeService({
    stateDir,
    runHealthCheck: async () => ({ result: 'Passou', reason: null }),
    publishAlert: async () => { publishes += 1; return true; },
  });
  const pass = await recovery.runTurn();
  assert.equal(pass.body.alert, null);
  assert.equal(publishes, 0);
  const row = await withTransaction({ stateDir }, async (db) => db.prepare('SELECT count(*) AS total FROM occurrences').get());
  assert.equal(row.total, 0);
});

test('referência substituída abre novo alerta e encerra o anterior', async (t) => {
  const stateDir = tempState(t);
  let reference = MOVIE;
  const publishes = [];
  const service = makeService({
    stateDir,
    readHealthCheck: async () => reference,
    publishAlert: async (options) => { publishes.push(options); return true; },
  });
  const first = await service.runTurn();
  assert.deepEqual(first.body.alert, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  reference = TV;
  const second = await service.runTurn();
  assert.deepEqual(second.body.alert, { id: 'alerta-2', status: ALERT_STATUS.CONFIRMED });
  assert.equal(publishes.length, 2);
  assert.match(publishes[1].job.reason, /sem stream/);
});

test('erro operacional preserva o alerta confirmado', async (t) => {
  const stateDir = tempState(t);
  let fail = true;
  const publishes = [];
  const service = makeService({
    stateDir,
    readHealthCheck: async () => {
      if (!fail) throw new Error('index.js ausente');
      return MOVIE;
    },
    publishAlert: async (options) => { publishes.push(options); return true; },
  });
  await service.runTurn();
  assert.equal(publishes.length, 1);
  fail = false;
  const operational = await service.runTurn();
  assert.equal(operational.statusCode, 503);
  fail = true;
  const again = await service.runTurn();
  assert.deepEqual(again.body.alert, { id: 'alerta-1', status: ALERT_STATUS.CONFIRMED });
  assert.equal(publishes.length, 1);
});

test('falha com URL e token não expõe segredo na resposta, no log nem no alerta', async (t) => {
  const stateDir = tempState(t);
  const logs = [];
  const messages = [];
  const service = createHealthService({
    rootDir: path.resolve('.'),
    manifest: { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'] }] },
    stateDir,
    ntfyChannel: 'topico-teste',
    readHealthCheck: async () => MOVIE,
    runHealthCheck: async () => ({ result: 'Falhou', reason: 'falha em https://cdn.example/v.m3u8?token=segredo' }),
    publishAlert: async (options) => { messages.push(options.job.reason); return true; },
    sanitizeText: requireOnlineSanitize(),
    now,
    alertIdFactory: idFactory(),
    logger: { error: (message) => logs.push(message) },
  });
  const turn = await service.runTurn();
  const serialized = JSON.stringify(turn.body);
  assert.doesNotMatch(serialized, /cdn\.example|segredo|topico-teste/);
  assert.doesNotMatch(logs.join('\n'), /cdn\.example|segredo|topico-teste/);
  assert.doesNotMatch(messages.join('\n'), /cdn\.example|segredo|topico-teste/);
});

test('serviço exige NTFY_CHANNEL válido', () => {
  const stateDir = path.join(createTempDir('health-alerts-config-'), 'state');
  for (const channel of ['', 'com espaço', 'a'.repeat(65)]) {
    assert.throws(() => makeService({ stateDir, ntfyChannel: channel }), /NTFY_CHANNEL inválido/);
  }
  assert.throws(() => createHealthService({
    rootDir: path.resolve('.'),
    manifest: { scrapers: [{ id: 'fonte-a', supportedTypes: ['movie'] }] },
    stateDir,
    ntfyChannel: undefined,
    readHealthCheck: async () => MOVIE,
    runHealthCheck: async () => ({ result: 'Passou' }),
    publishAlert: async () => true,
  }), /NTFY_CHANNEL inválido/);
});
