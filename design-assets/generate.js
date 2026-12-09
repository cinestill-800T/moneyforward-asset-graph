// Render the current debug build with synthetic data only; no live account or profile.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer');
const sharp = require('sharp');
const repo = path.resolve(__dirname, '..');
const build = path.join(repo, 'debug/moneyforward-asset-graph');
const out = path.join(repo, 'release/store-assets');
const snapshotDate = '2026-10-15T03:00:00+09:00';
const manifest = require(path.join(build, 'manifest.json'));
const screenshots = ['screenshot-01-monthly.png', 'screenshot-02-breakdown.png', 'screenshot-03-change.png', 'screenshot-04-daily.png', 'screenshot-05-light-export.png'];
const mime = file => file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8';
(async () => {
  await fs.mkdir(out, { recursive: true });
  const header = execFileSync('python3', ['-c', 'import sys; sys.stdout.buffer.write("日付,合計,預金・現金,株式,投資信託,年金\\r\\n".encode("shift_jis"))']);
  const fixture = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>Asset Graph — サンプル画面</title>
    <link rel="stylesheet" href="/bundle/style.css"><body style="margin:0;background:#171c24">
    <script>const values={};window.chrome??={};chrome.runtime={getURL:p=>location.origin+'/bundle/'+p,getManifest:()=>(${JSON.stringify(manifest)})};chrome.storage={local:{get:async k=>k===null?{...values}:{[k]:values[k]},set:async v=>Object.assign(values,v),remove:async ks=>[].concat(ks).forEach(k=>delete values[k])}};</script>
    <script src="/bundle/src/assets/chart.min.js"></script><script src="/bundle/loader.js"></script></body></html>`;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(fixture); }
      const base = url.pathname.startsWith('/bundle/') ? build : url.pathname.startsWith('/output/') ? out : __dirname;
      const relative = url.pathname.replace(/^\/(bundle|output)\//, '').replace(/^\//, '');
      const file = path.resolve(base, relative);
      assert.ok(file.startsWith(base + path.sep));
      res.setHeader('Content-Type', mime(file));
      res.end(await fs.readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const errors = [];
  const captures = [];
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.MF_CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
      headless: true, pipe: true, defaultViewport: { width: 1440, height: 1200, deviceScaleFactor: 2 }
    });
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.emulateTimezone('Asia/Tokyo');
    await page.evaluateOnNewDocument(date => {
      const OriginalDate = Date;
      window.Date = class extends OriginalDate {
        constructor(...args) { super(...(args.length ? args : [date])); }
        static now() { return new OriginalDate(date).getTime(); }
      };
    }, snapshotDate);
    await page.setRequestInterception(true);
    page.on('request', async request => {
      const url = request.url();
      if (url.startsWith(origin + '/') || url.startsWith('data:')) return void request.continue();
      const match = /^https:\/\/moneyforward\.com\/bs\/history\/list\/(\d{4}-\d{2}-\d{2})\/monthly\/csv$/.exec(url);
      if (!match) { errors.push(`Unexpected network request: ${url}`); return void request.abort(); }
      const date = match[1], days = Number(date.slice(8));
      const rows = Array.from({ length: days }, (_, i) => {
        const day = `${date.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
        const t = (Date.parse(day) - Date.parse('2025-01-01')) / 86400000;
        const cash = Math.round(3500000 + 140 * t + 90000 * Math.sin(t / 34));
        const stocks = Math.round(4100000 + 2800 * t + 460000 * Math.sin(t / 31) + 130000 * Math.cos(t / 8));
        const funds = Math.round(2600000 + 1900 * t + 130000 * Math.sin(t / 24));
        const pension = Math.round(1800000 + 650 * t);
        return [day, cash + stocks + funds + pension, cash, stocks, funds, pension].join(',');
      });
      await request.respond({ status: 200, contentType: 'text/csv', headers: { 'Access-Control-Allow-Origin': origin }, body: Buffer.concat([header, Buffer.from(rows.join('\r\n'))]) });
    });
    await page.goto(origin, { waitUntil: 'networkidle0' });
    await page.click('#btn-show-graph');
    const idle = () => page.waitForFunction(() => document.querySelector('#mf-modal-fetch') && !document.querySelector('#mf-modal-fetch').disabled);
    const click = async (action, value) => { await page.click(`[data-action="${action}"]${value === undefined ? '' : `[data-value="${value}"]`}`); await idle(); };
    const capture = async name => {
      await page.mouse.move(0, 0);
      await page.evaluate(async () => { await document.fonts.ready; document.querySelector('.mf-dialog').scrollTop = 0; Chart.getChart('mf-chart').update('none'); await new Promise(requestAnimationFrame); });
      const layout = await page.$eval('.mf-dialog', el => ({client:el.clientHeight, scroll:el.scrollHeight}));
      assert.ok(layout.scroll <= layout.client + 1, `${name}: dialog must be fully visible ${JSON.stringify(layout)}`);
      const png = await (await page.$('.mf-dialog')).screenshot();
      captures.push({ name, src: 'data:image/png;base64,' + Buffer.from(png).toString('base64') });
    };
    await idle(); await click('period', '1');
    await page.select('#mf-select-day', '15'); await idle(); await capture(screenshots[0]);
    await click('mode', 'stacked'); await capture(screenshots[1]);
    await click('mode', 'difference'); await capture(screenshots[2]);
    await click('mode', 'total'); await click('granularity', 'daily');
    await click('monthNumber', '9'); await click('ma', '20'); await capture(screenshots[3]);
    await click('period', '1'); await click('ma', '0');
    await click('settings'); await page.click('#mf-dark-mode-toggle'); await page.click('#mf-settings-save');
    await page.waitForSelector('.mf-settings-overlay', { hidden: true });
    await page.click('.mf-export summary'); await capture(screenshots[4]);
    assert.deepEqual(errors, [], 'No unexpected network requests or script errors');
    assert.equal(await page.$('#mf-prediction'), null);
    const artwork = await sharp(path.join(repo, 'src/assets/icon.svg')).resize(96, 96).png().toBuffer();
    await sharp(artwork).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(path.join(out, 'store-icon-128.png'));
    await fs.copyFile(path.join(out, 'store-icon-128.png'), path.join(repo, 'src/assets/icon128.png'));
    await page.goto(`${origin}/generator.html`, { waitUntil: 'networkidle0' });
    await page.evaluate(captures => {
      const copy = [
        '抽出日を「15日」にした月次グラフです。',
        '「内訳」に切り替えると、資産の種類ごとに表示します。',
        '「増減」では前回の表示時点との差を確認できます。入出金も含まれます。',
        '9月の日次グラフに、20日移動平均を重ねた画面です。',
        'ライト表示で「エクスポート」を開いた画面です。CSV保存・コピーを選べます。'
      ];
      captures.forEach((capture, i) => {
        const section = document.createElement('section');
        section.className = 'asset screenshot'; section.id = 'shot-' + i;
        section.innerHTML = '<img class="screen" alt="架空データを表示した拡張機能"><footer><p data-text></p><span data-text>サンプルデータ</span></footer>';
        section.querySelector('p').textContent = copy[i];
        section.querySelector('img').src = capture.src;
        document.body.append(section);
      });
      document.querySelectorAll('.product').forEach(img => { img.src = captures[0].src; });
    }, captures);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(img => img.decode())); });
    for (const [id, name, width, height] of [
      ...screenshots.map((name, i) => ['shot-' + i, name, 1280, 800]),
      ['promo-440', 'promo-small-440x280.png', 440, 280],
      ['marquee-1400', 'promo-marquee-1400x560.png', 1400, 560]
    ]) {
      const element = await page.$('#' + id);
      assert.ok(element);
      const overflow = await element.evaluate(el => [...el.querySelectorAll('[data-text]')].some(text => { const r=text.getBoundingClientRect(), b=el.getBoundingClientRect(); return r.left<b.left || r.right>b.right || r.top<b.top || r.bottom>b.bottom; }));
      assert.equal(overflow, false, `${id}: text must stay on canvas`);
      await sharp(await element.screenshot()).resize(width, height).flatten({ background: '#171c24' }).png().toFile(path.join(out, name));
    }
    await fs.writeFile(path.join(out, 'asset-manifest.json'), JSON.stringify({ version: manifest.version, sampleDate: snapshotDate, data: 'synthetic', screenshots, icon: 'store-icon-128.png', promos: ['promo-small-440x280.png', 'promo-marquee-1400x560.png'] }, null, 2) + '\n');
    console.log(`Generated 5 screenshots, store icon, and 2 promotional images for v${manifest.version} in release/store-assets/`);
  } finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
