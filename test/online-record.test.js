const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createTempDir } = require('./support/temp-dir');

const DOC = `# Provedores

| Provedor | movie | tv | anime | dorama | novela | donghua | anos-2mil | gl | Tipo | Status | Última verificação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| \`betor\` | — | — | — | — | — | — | — | — | P2P | 🟠 Não verificado | — |
| \`dooplay\` | — | — | — | — | — | — | — | — | HTTP | 🟠 Não verificado | — |
`;
const DATE = '2026-11-12T10:00:00.000Z';
const REFERENCE = 'prism/all/all/all';
const provider = { id: 'betor', supportedTypes: ['movie', 'tv'] };
let recordRun;
let aggregateProvider;
let OUTCOMES;
let evaluationIdentity;

test.before(async () => {
  ({ recordRun } = await import('./online/lib/record.mjs'));
  ({ aggregateProvider, OUTCOMES } = await import('./online/lib/classify.mjs'));
  ({ evaluationIdentity } = await import('./online/lib/identity.mjs'));
});

function setup(t) {
  const rootDir = createTempDir('online-record-');
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  const file = path.join(rootDir, 'providers.md');
  fs.writeFileSync(file, DOC, 'utf8');
  return { rootDir, read: () => fs.readFileSync(file, 'utf8') };
}

function sample(mediaType, resolved, tags = []) {
  return Array.from({ length: 5 }, (_, index) => ({
    mediaType,
    outcome: index < resolved ? OUTCOMES.RESOLVED : OUTCOMES.EMPTY,
    tags: tags[index] ?? [],
    title: 'Título individual',
    reason: 'https://exemplo.test/x?token=segredo',
  }));
}

function reportOf(cases, overrides = {}) {
  const subject = overrides.provider ?? provider;
  return {
    provider: subject,
    generatedAt: DATE,
    identity: { combination: REFERENCE },
    selection: { seed: 'semente-fixa', algorithm: 'sha256-fisher-yates-v1' },
    cases,
    summary: aggregateProvider({ provider: subject, cases }),
    ...overrides,
  };
}

test('registra somente a linha do provedor com os resultados por tipo e por tag', (t) => {
  const { rootDir, read } = setup(t);
  const report = reportOf([
    ...sample('movie', 3, [['anime', 'donghua'], [], [], ['anime']]),
    ...sample('tv', 5, [['dorama'], ['anime']]),
  ]);
  const result = recordRun({ rootDir, report });
  const doc = read();

  assert.equal(result.changed, true);
  assert.equal(result.status, 'Estável');
  assert.equal(result.date, '2026-11-12');
  assert.equal(doc, DOC.replace(
    '| `betor` | — | — | — | — | — | — | — | — | P2P | 🟠 Não verificado | — |',
    '| `betor` | ✅ 3/5 | ✅ 5/5 | ✅ 2/3 | ✅ 1/1 | — | ✅ 1/1 | — | — | P2P | 🟢 Estável | 2026-11-12 |',
  ));
  assert.deepEqual(fs.readdirSync(rootDir), ['providers.md']);
  assert.equal(recordRun({ rootDir, report }).changed, false);
  assert.equal(read(), doc);
});

test('nova rodada substitui os resultados, inclusive os negativos e inconclusivos', (t) => {
  const { rootDir, read } = setup(t);
  recordRun({ rootDir, report: reportOf([...sample('movie', 5), ...sample('tv', 5)]) });

  const tv = sample('tv', 0, [['novela'], ['dorama']]);
  tv[0].outcome = OUTCOMES.INCONCLUSIVE;
  recordRun({
    rootDir,
    report: reportOf([...sample('movie', 0), ...tv], { generatedAt: '2026-11-13T10:00:00.000Z' }),
  });

  assert.match(read(), /\| `betor` \| ❌ 0\/5 \| 0\/5 inconclusivo \| — \| ❌ 0\/1 \| 0\/1 inconclusivo \| — \| — \| — \| P2P \| 🟠 Não verificado \| 2026-11-13 \|/u);
});

test('tipo fora do escopo recebe ❌', (t) => {
  const { rootDir, read } = setup(t);
  const tvOnly = { ...provider, supportedTypes: ['tv'] };
  recordRun({ rootDir, report: reportOf([], { provider: tvOnly }) });
  assert.match(read(), /\| `betor` \| ❌ \| — \| — \| — \| — \| — \| — \| — \| P2P \| 🟠 Não verificado \| 2026-11-12 \|/u);
});

test('combinação filtrada e provedor ausente não alteram a tabela', (t) => {
  const { rootDir, read } = setup(t);
  assert.throws(
    () => recordRun({ rootDir, report: reportOf([], { identity: { combination: 'prism/HTTP/all/all' } }) }),
    /registro público exige prism\/all\/all\/all/,
  );
  assert.throws(
    () => recordRun({ rootDir, report: reportOf([], { provider: { ...provider, id: 'ausente' } }) }),
    /provedor "ausente" não está na tabela/,
  );
  assert.equal(read(), DOC);
});

test('troca de pacote, tipos, perfil ou catálogo muda a identidade', () => {
  const catalogs = {
    movie: { revision: '1', titles: [] },
    tv: { revision: '1', titles: [] },
  };
  const base = {
    packageHash: 'b'.repeat(64),
    supportedTypes: ['movie', 'tv'],
    profile: { exclusiveTag: null },
    catalogs,
  };
  const variants = [
    { packageHash: 'e'.repeat(64) },
    { supportedTypes: ['tv'] },
    { profile: { exclusiveTag: 'anime' } },
    { catalogs: { ...catalogs, movie: { ...catalogs.movie, revision: '2' } } },
  ];
  const expected = evaluationIdentity(base).hash;
  for (const variant of variants) {
    assert.notEqual(evaluationIdentity({ ...base, ...variant }).hash, expected);
  }
});
