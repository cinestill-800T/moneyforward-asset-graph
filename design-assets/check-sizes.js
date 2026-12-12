const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const sharp = require('sharp');
const path = require('node:path');
const out = path.resolve(__dirname, '../release/store-assets');
const assets = [
  ['store-icon-128.png', 128, 128, true],
  ['screenshot-01-monthly.png', 1280, 800, false],
  ['screenshot-02-breakdown.png', 1280, 800, false],
  ['screenshot-03-change.png', 1280, 800, false],
  ['screenshot-04-daily.png', 1280, 800, false],
  ['screenshot-05-light-export.png', 1280, 800, false],
  ['promo-small-440x280.png', 440, 280, false],
  ['promo-marquee-1400x560.png', 1400, 560, false]
];
(async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(out, 'asset-manifest.json'), 'utf8'));
  assert.equal(manifest.version, require('../manifest.json').version, 'Store assets must use the current version');
  assert.equal(manifest.data, 'synthetic');
  assert.deepEqual([manifest.icon, ...manifest.screenshots, ...manifest.promos], assets.map(([name]) => name));
  assert.deepEqual(await fs.readFile(path.join(out, manifest.icon)), await fs.readFile(path.resolve(__dirname, '../src/assets/icon128.png')), 'Package and store icons must match');
  for (const [name, width, height, alpha] of assets) {
    const metadata = await sharp(path.join(out, name)).metadata();
    assert.equal(metadata.width, width, name); assert.equal(metadata.height, height, name);
    assert.equal(metadata.hasAlpha, alpha, name); assert.equal(metadata.format, 'png', name);
    assert.equal(metadata.channels, alpha ? 4 : 3, name);
    console.log(`${name}: ${width}x${height}, ${alpha ? 'RGBA' : 'RGB'}`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
