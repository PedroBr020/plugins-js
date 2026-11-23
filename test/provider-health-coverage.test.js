const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('todo provedor ativo tem @healthCheck e os desativados ficam fora da exigência', async () => {
  const { readHealthCheck } = await import('./online/lib/reference.mjs');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'manifest.json'), 'utf8'));
  const active = manifest.scrapers.filter((scraper) => scraper.enabled !== false);
  const disabled = manifest.scrapers.filter((scraper) => scraper.enabled === false);

  const missing = [];
  for (const scraper of active) {
    const reference = readHealthCheck({
      rootDir: ROOT,
      providerId: scraper.id,
      supportedTypes: scraper.supportedTypes,
    });
    if (reference === null) missing.push(scraper.id);
  }

  assert.deepEqual(missing, [], `Provedores ativos sem @healthCheck: ${missing.join(', ')}`);
  assert.ok(active.length > 0, 'manifest sem provedor ativo');
  assert.equal(active.length + disabled.length, manifest.scrapers.length);
});
