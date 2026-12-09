// Preview assets only. This script never replaces the extension's icons.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { icon as currentIcon } from '../src/ui/shared.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'debug/icon-samples');
const labels = { chart: 'グラフ', refresh: '更新', download: '保存', settings: '設定', sun: 'テーマ', chevron: '開閉', close: '閉じる' };
const svg = (body, width = 1.8) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const logo = (background, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><rect width="128" height="128" rx="28" fill="${background}"/>${body}</svg>`;
const variants = [
  {
    id: 'a', name: 'ライン', description: '細い線で揃えた、軽やかなデザインです。',
    detail: '濃紺のロゴに、青い折れ線を合わせました。操作アイコンは余白を広く取り、すっきり見せています。',
    logo: logo('#171c24', '<path d="m28 86 23-27 19 14 29-34" fill="none" stroke="#76a6ff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><circle cx="99" cy="39" r="6" fill="#e6edf6"/>'),
    icons: {
      chart: '<path d="m3.5 18 5.8-7 4.8 3.6L20.5 6"/><circle cx="20.5" cy="6" r="1" fill="currentColor" stroke="none"/>',
      refresh: '<path d="M20 4.5v5h-5M4 19.5v-5h5M19.3 9.3a7.5 7.5 0 0 0-12.8-3M4.7 14.7a7.5 7.5 0 0 0 12.8 3"/>',
      download: '<path d="M12 3.5v11m-4-4 4 4 4-4M4.5 16v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
      settings: '<path d="M3.5 7h5m4 0h8M3.5 17h10m4 0h3M9 4.5v5m8 5v5"/>',
      sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
      chevron: '<path d="m6 9 6 6 6-6"/>',
      close: '<path d="m6.5 6.5 11 11m-11 0 11-11"/>'
    }, weight: 1.7
  },
  {
    id: 'b', name: 'ソリッド', description: '小さくても目に留まる、力強い形です。',
    detail: '青い背景と太い棒グラフで、輪郭をはっきりさせました。操作アイコンにも塗りと太めの線を使っています。',
    logo: logo('#76a6ff', '<rect x="27" y="72" width="18" height="28" rx="4" fill="#171c24"/><rect x="55" y="50" width="18" height="50" rx="4" fill="#171c24"/><rect x="83" y="28" width="18" height="72" rx="4" fill="#ffffff"/>'),
    icons: {
      chart: '<g fill="currentColor" stroke="none"><rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/></g>',
      refresh: '<path d="M19.3 8a8 8 0 0 0-13-2M4.7 16a8 8 0 0 0 13 2"/><path d="M21 3.5v6h-6M3 20.5v-6h6" stroke="none" fill="currentColor"/>',
      download: '<path d="M10 3h4v8h4l-6 6-6-6h4Z" fill="currentColor" stroke="none"/><path d="M4 17v4h16v-4"/>',
      settings: '<path d="M3 7h18M3 17h18"/><rect x="6" y="3.5" width="5" height="7" rx="1.5" fill="currentColor" stroke="none"/><rect x="14" y="13.5" width="5" height="7" rx="1.5" fill="currentColor" stroke="none"/>',
      sun: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/><path d="M12 2v1m0 18v1M2 12h1m18 0h1M5 5l.7.7m12.6 12.6.7.7M5 19l.7-.7M18.3 5.7 19 5"/>',
      chevron: '<path d="m6 9 6 6 6-6"/>',
      close: '<path d="m6 6 12 12M6 18 18 6"/>'
    }, weight: 2.5
  },
  {
    id: 'c', name: 'モノグラム', description: '「A」を使った、印象に残るデザインです。',
    detail: 'ミント色に、Assetの「A」を図案化しました。操作アイコンには淡い面を添え、線だけの案とは違う奥行きを持たせています。',
    logo: logo('#7ed8ac', '<path d="m23 98 31-68h20l31 68H85l-7-16H49l-7 16Zm33-32h15l-7.5-18Z" fill="#171c24" fill-rule="evenodd"/>'),
    icons: {
      chart: '<path d="m3.5 18 5.8-7 4.8 3.6L20.5 6v15h-17Z" fill="currentColor" opacity=".2" stroke="none"/><path d="m3.5 18 5.8-7 4.8 3.6L20.5 6M3.5 21h17"/>',
      refresh: '<circle cx="12" cy="12" r="8" fill="currentColor" opacity=".14" stroke="none"/><path d="M20 4.5v5h-5M4 19.5v-5h5M19.3 9.3a7.5 7.5 0 0 0-12.8-3M4.7 14.7a7.5 7.5 0 0 0 12.8 3"/>',
      download: '<rect x="4" y="14.5" width="16" height="6.5" rx="2" fill="currentColor" opacity=".2" stroke="none"/><path d="M12 3.5v11m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
      settings: '<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" opacity=".14" stroke="none"/><path d="M5 8h3m4 0h7M5 16h7m4 0h3"/><circle cx="10" cy="8" r="2"/><circle cx="14" cy="16" r="2"/>',
      sun: '<circle cx="12" cy="12" r="4" fill="currentColor" opacity=".2" stroke="none"/><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
      chevron: '<path d="m6 9 6 6 6-6Z" fill="currentColor" opacity=".2" stroke="none"/><path d="m6 9 6 6 6-6"/>',
      close: '<circle cx="12" cy="12" r="9" fill="currentColor" opacity=".14" stroke="none"/><path d="m8 8 8 8m-8 0 8-8"/>'
    }, weight: 1.8
  }
];

await mkdir(out, { recursive: true });
for (const variant of variants) {
  const directory = path.join(out, variant.id);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'logo.svg'), variant.logo);
  for (const size of [16, 32, 48, 128]) {
    await sharp(Buffer.from(variant.logo)).resize(size, size).png().toFile(path.join(directory, `icon${size}.png`));
  }
  for (const [name, body] of Object.entries(variant.icons)) {
    variant.icons[name] = svg(body, variant.weight);
    await writeFile(path.join(directory, `${name}.svg`), variant.icons[name]);
  }
}
const incumbent = Object.fromEntries(Object.keys(labels).map(name => [name, currentIcon(name)]));
const currentLogo = `data:image/png;base64,${(await readFile(path.join(root, 'src/assets/icon128.png'))).toString('base64')}`;
const data = JSON.stringify({ variants, incumbent, currentLogo, labels }).replaceAll('<', '\\u003c');
const template = await readFile(path.join(root, 'design-assets/icon-samples.html'), 'utf8');
const styles = await readFile(path.join(root, 'style.css'), 'utf8');
await writeFile(path.join(out, 'index.html'), template.replace('/* APP_STYLES */', styles).replace('/* SAMPLE_DATA */', data).replace('src="../../src/assets/icon128.png"', `src="${currentLogo}"`));

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.MF_CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    headless: true, pipe: true, args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1360, height: 1100, deviceScaleFactor: 1.5 }
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(path.join(out, 'index.html')).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.$$eval('.proposal', elements => elements.length), 3);
  assert.equal(await page.$$eval('.icon-row svg', elements => elements.length), 42);
  for (const id of ['a', 'b', 'c', 'current']) {
    await page.click(`#option-${id}`);
    assert.equal(await page.$eval('#context-preview', element => element.dataset.variant), id);
  }
  await page.click('#option-a');
  await page.click('#theme-light');
  assert.equal(await page.$eval('#context-preview', element => element.dataset.theme), 'light');
  await page.click('#theme-dark');
  await page.evaluate(() => scrollTo(0, 0));
  const height = await page.$eval('#comparison', element => Math.ceil(element.getBoundingClientRect().bottom));
  await page.screenshot({ path: path.join(out, 'comparison.png'), clip: { x: 0, y: 0, width: 1360, height } });
  await page.screenshot({ path: path.join(out, 'desktop.png'), fullPage: true });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await page.screenshot({ path: path.join(out, 'mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile page does not overflow');
  assert.deepEqual(errors, []);
  console.log('PASS: 3 proposals, 7 icons in both themes, variant/theme controls, mobile width, no page errors.');
  console.log(`Preview: ${path.join(out, 'index.html')}`);
} finally {
  await browser?.close();
}
