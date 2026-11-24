const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'manifest.json'), 'utf8'));
const TEMP_DOC = `# Provedores

| Provedor | movie | tv | anime | dorama | novela | donghua | anos-2mil | gl | Tipo | Status | Última verificação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| \`betor\` | ✅ 1/5 | ❌ 0/5 | ✅ 1/3 | — | — | — | — | — | P2P | 🔵 Parcial | 2026-11-12 |
`;
const betor = { id: 'betor', supportedTypes: ['movie', 'tv'] };
let validateProvidersDocument;

test.before(async () => {
  ({ validateProvidersDocument } = await import('./online/lib/providers-document.mjs'));
});

function validate(markdown, provider = betor) {
  return validateProvidersDocument({ markdown, manifest: { scrapers: [provider] } });
}

test('providers.md tem uma única tabela e lista exatamente os provedores do manifest', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'providers.md'), 'utf8');
  const rows = validateProvidersDocument({ markdown, manifest });
  assert.deepEqual(rows.map((row) => row.id).sort(), manifest.scrapers.map((scraper) => scraper.id).sort());
});

test('concilia amostra, resultado, tipos suportados, status e data', () => {
  assert.doesNotThrow(() => validate(TEMP_DOC));
  assert.throws(() => validate(TEMP_DOC.replace('🔵 Parcial', '🟢 Estável')), /esperado "🔵 Parcial"/);
  assert.throws(() => validate(TEMP_DOC.replace('✅ 1/5', '✅ 1/3')), /amostra inválida.*movie/);
  assert.throws(() => validate(TEMP_DOC.replace('✅ 1/5', '✅ 0/5')), /resultado de catálogo inválido/);
  assert.throws(() => validate(TEMP_DOC.replace('✅ 1/3', '✅ 2/3')), /resultado de anime excede a amostra/);
  assert.doesNotThrow(() => validate(TEMP_DOC.replace('| — | — | P2P |', '| ✅ 1/1 | — | P2P |')));
  assert.throws(() => validate(TEMP_DOC.replace('| — | — | P2P |', '| ✅ 2/2 | — | P2P |')), /anos-2mil excede a amostra/);
  assert.doesNotThrow(() => validate(TEMP_DOC.replace('| — | — | P2P |', '| — | ✅ 1/1 | P2P |')));
  assert.throws(() => validate(TEMP_DOC.replace('| — | — | P2P |', '| — | ✅ 2/2 | P2P |')), /gl excede a amostra/);
  assert.throws(() => validate(TEMP_DOC.replace('2026-11-12', '—')), /última verificação.*sem data/);
  assert.throws(() => validate(TEMP_DOC, { ...betor, supportedTypes: ['tv'] }), /não suporta movie/);
});

test('aceita última data conhecida com evidência limpa e sem nova rodada', () => {
  const pending = TEMP_DOC
    .replace('✅ 1/5 | ❌ 0/5 | ✅ 1/3', '— | — | —')
    .replace('🔵 Parcial', '🟠 Não verificado');
  assert.doesNotThrow(() => validate(pending));
  assert.doesNotThrow(() => validate(pending.replace('2026-11-12', '—')));
});

test('status Desativado na tabela é rejeitado', () => {
  assert.throws(
    () => validate(TEMP_DOC.replace('🔵 Parcial', '⚫ Desativado')),
    /status de "betor" na tabela é "⚫ Desativado", esperado "🔵 Parcial"/,
  );
});

test('rejeita seção extra, URL de stream, credencial e hash', () => {
  assert.throws(() => validate(TEMP_DOC + '\n## BeTor\n'), /deve conter somente a tabela/);
  for (const value of ['https://exemplo.test/stream', 'token=segredo', 'a'.repeat(64), 'magnet:?xt=hash']) {
    assert.throws(() => validate(TEMP_DOC.replace('P2P', value)), /URL, credencial ou hash não permitido/);
  }
});

test('aceita somente P2P e HTTP como tipos de entrega', () => {
  assert.doesNotThrow(() => validate(TEMP_DOC.replace('P2P', 'HTTP')));
  assert.throws(() => validate(TEMP_DOC.replace('P2P', 'HLS')), /tipo de entrega inválido/);
});
