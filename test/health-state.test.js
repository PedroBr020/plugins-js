const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { createTempDir } = require('./support/temp-dir');

const ROOT = path.join(__dirname, '..');
const STATE_MODULE = path.join(ROOT, 'lib', 'health', 'state.js');
const { activeProviderIds, nextProviderId, withTurn } = require(STATE_MODULE);

function tempState(t) {
  const dir = createTempDir('health-state-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'state');
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function runScript(t, body) {
  const dir = createTempDir('health-state-child-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'child.cjs');
  fs.writeFileSync(file, body);
  return spawnSync(process.execPath, [file], { encoding: 'utf8' });
}

test('provedores ativos ignoram desativados e saem em ordem lexicográfica', () => {
  const manifest = {
    scrapers: [
      { id: 'fonte-c', enabled: true },
      { id: 'fonte-a' },
      { id: 'fonte-b', enabled: false },
      { id: 'fonte-a' },
    ],
  };
  assert.deepEqual(activeProviderIds(manifest), ['fonte-a', 'fonte-c']);
  assert.deepEqual(activeProviderIds({ scrapers: [] }), []);
  assert.throws(() => activeProviderIds({}), /manifest sem a lista scrapers/);
});

test('rotação percorre a ordem e volta ao primeiro', () => {
  const active = ['fonte-a', 'fonte-b', 'fonte-c'];
  assert.equal(nextProviderId(active, null), 'fonte-a');
  assert.equal(nextProviderId(active, 'fonte-a'), 'fonte-b');
  assert.equal(nextProviderId(active, 'fonte-b'), 'fonte-c');
  assert.equal(nextProviderId(active, 'fonte-c'), 'fonte-a');
  assert.equal(nextProviderId([], 'fonte-a'), null);
});

test('ID removido do manifest continua a rotação pelo próximo ativo', () => {
  const active = ['fonte-a', 'fonte-c'];
  assert.equal(nextProviderId(active, 'fonte-b'), 'fonte-c');
  assert.equal(nextProviderId(active, 'fonte-c'), 'fonte-a');
});

test('posição é persistida e retomada em conexões distintas', async (t) => {
  const stateDir = tempState(t);
  const activeIds = ['fonte-a', 'fonte-b', 'fonte-c'];
  const selections = [];
  for (let index = 0; index < 4; index += 1) {
    const selected = await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
    selections.push(selected);
  }
  assert.deepEqual(selections, ['fonte-a', 'fonte-b', 'fonte-c', 'fonte-a']);
  assert.ok(fs.existsSync(path.join(stateDir, 'providers-health.sqlite')));
});

test('provedores desativados não entram na rotação', async (t) => {
  const stateDir = tempState(t);
  const manifest = {
    scrapers: [
      { id: 'fonte-c' },
      { id: 'fonte-b', enabled: false },
      { id: 'fonte-a' },
    ],
  };
  const activeIds = activeProviderIds(manifest);
  const first = await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
  const second = await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(first, 'fonte-a');
  assert.equal(second, 'fonte-c');
});

test('último ID removido do manifest não bloqueia a rotação', async (t) => {
  const stateDir = tempState(t);
  await withTurn({ stateDir, activeIds: ['fonte-a', 'fonte-b', 'fonte-c'] }, async () => null);
  const second = await withTurn({ stateDir, activeIds: ['fonte-a', 'fonte-b', 'fonte-c'] }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(second, 'fonte-b');
  const third = await withTurn({ stateDir, activeIds: ['fonte-a', 'fonte-c'] }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(third, 'fonte-c');
  const fourth = await withTurn({ stateDir, activeIds: ['fonte-a', 'fonte-c'] }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(fourth, 'fonte-a');
});

test('processos distintos continuam a mesma rotação', (t) => {
  const stateDir = tempState(t);
  const child = runScript(t, `
    const { withTurn } = require(${JSON.stringify(STATE_MODULE)});
    withTurn({ stateDir: ${JSON.stringify(stateDir)}, activeIds: ['fonte-a', 'fonte-b'] },
      async ({ selectedProviderId }) => selectedProviderId)
      .then((selected) => { process.stdout.write(String(selected)); })
      .catch((error) => { console.error(error.message); process.exit(1); });
  `);
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout, 'fonte-a');
  return withTurn({ stateDir, activeIds: ['fonte-a', 'fonte-b'] }, async ({ selectedProviderId }) => selectedProviderId)
    .then((selected) => assert.equal(selected, 'fonte-b'));
});

test('interrupção antes do commit desfaz a transação e preserva a posição', async (t) => {
  const stateDir = tempState(t);
  const activeIds = ['fonte-a', 'fonte-b'];
  await withTurn({ stateDir, activeIds }, async () => null);
  await assert.rejects(
    withTurn({ stateDir, activeIds }, async ({ db }) => {
      db.exec('CREATE TABLE IF NOT EXISTS teste (valor TEXT)');
      db.prepare('INSERT INTO teste VALUES (?)').run('não deve persistir');
      throw new Error('interrompido');
    }),
    /interrompido/,
  );
  const selected = await withTurn({ stateDir, activeIds }, async ({ db, selectedProviderId }) => {
    const row = db.prepare("SELECT count(*) AS total FROM sqlite_master WHERE name = 'teste'").get();
    return { selectedProviderId, hasTable: row.total > 0 };
  });
  assert.deepEqual(selected, { selectedProviderId: 'fonte-b', hasTable: false });
});

test('processo encerrado no meio da transação não confirma a vez', async (t) => {
  const stateDir = tempState(t);
  const activeIds = ['fonte-a', 'fonte-b'];
  await withTurn({ stateDir, activeIds }, async () => null);
  const child = runScript(t, `
    const { withTurn } = require(${JSON.stringify(STATE_MODULE)});
    withTurn({ stateDir: ${JSON.stringify(stateDir)}, activeIds: ['fonte-a', 'fonte-b'] },
      async () => { process.exit(7); });
  `);
  assert.equal(child.status, 7);
  const selected = await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(selected, 'fonte-b');
});

test('requisição concorrente aguarda a vez e recebe o provedor seguinte', async (t) => {
  const stateDir = tempState(t);
  const activeIds = ['fonte-a', 'fonte-b'];
  const order = [];
  let overlapped = false;
  let running = false;
  const first = withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => {
    running = true;
    order.push(selectedProviderId);
    await delay(150);
    running = false;
    return selectedProviderId;
  });
  await delay(20);
  const second = withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => {
    overlapped = running;
    order.push(selectedProviderId);
    return selectedProviderId;
  });
  const results = await Promise.all([first, second]);
  assert.deepEqual(results, ['fonte-a', 'fonte-b']);
  assert.deepEqual(order, ['fonte-a', 'fonte-b']);
  assert.equal(overlapped, false);
});

test('espera esgotada falha sem reservar outro provedor', async (t) => {
  const stateDir = tempState(t);
  const activeIds = ['fonte-a', 'fonte-b'];
  const holder = withTurn({ stateDir, activeIds }, async () => {
    await delay(300);
    return 'fonte-a';
  });
  await delay(20);
  await assert.rejects(
    withTurn({ stateDir, activeIds, waitMs: 50 }, async ({ selectedProviderId }) => selectedProviderId),
    (error) => error.code === 'HEALTH_STATE_BUSY' && /espera pela vez excedeu 50 ms/.test(error.message),
  );
  assert.equal(await holder, 'fonte-a');
  const next = await withTurn({ stateDir, activeIds }, async ({ selectedProviderId }) => selectedProviderId);
  assert.equal(next, 'fonte-b');
});

test('lista vazia não cria estado nem chama o manipulador', async (t) => {
  const stateDir = tempState(t);
  let called = false;
  const result = await withTurn({ stateDir, activeIds: [] }, async () => {
    called = true;
  });
  assert.equal(result, null);
  assert.equal(called, false);
  assert.equal(fs.existsSync(stateDir), false);
});

test('diretório de estado ausente é erro explícito', async () => {
  await assert.rejects(
    withTurn({ stateDir: '', activeIds: ['fonte-a'] }, async () => null),
    /PROVIDERS_HEALTH_STATE_DIR não definido/,
  );
});
