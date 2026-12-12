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
const snapshotDate = '2026-12-12T10:09:00+09:00';
// Match the approved mock's 13 fictional balances on the 12th of each month.
const amounts = [11298120, 11586300, 11432100, 11854700, 11616900, 11748200, 12168700, 12324300, 12045900, 12187200, 12572400, 12413800, 12846320];
const dates = amounts.map((_, i) => Date.UTC(2025, 11 + i, 12));
function sampleRow(day) {
  const time = Date.parse(day);
  const k = (time - dates[0]) / 86400000;
  const i = dates.findIndex(t => t >= time);
  let total;
  if (i === 0) {
    total = Math.round(amounts[0] * Math.exp(k / 5250) * (1 + .039 * Math.sin(k / 86) + .012 * Math.sin(k / 26) + .004 * Math.sin(k / 4)));
  } else {
    const t = (time - dates[i - 1]) / (dates[i] - dates[i - 1]);
    const movement = Math.sin(t * Math.PI) * (79000 * Math.cos(k / 4.7) + 36000 * Math.sin(k * 1.7));
    total = Math.round(amounts[i - 1] * (1 - t) + amounts[i] * t + movement);
  }
  const cash = Math.round(total * (.22 + .024 * Math.sin(k / 90)));
  const funds = Math.round(total * (.35 + .033 * Math.cos(k / 160)));
  return [day, total, cash, funds, total - cash - funds].join(',');
}
const manifest = require(path.join(build, 'manifest.json'));
const screenshots = ['screenshot-01-monthly.png', 'screenshot-02-breakdown.png', 'screenshot-03-change.png', 'screenshot-04-daily.png', 'screenshot-05-light-export.png'];
const mime = file => file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8';
(async () => {
  await fs.mkdir(out, { recursive: true });
  const header = execFileSync('python3', ['-c', 'import sys; sys.stdout.buffer.write("日付,合計,預金・現金,投資信託,株式\\r\\n".encode("shift_jis"))']);
  const fixture = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>Asset Graph — サンプル画面</title>
    <link rel="stylesheet" href="/bundle/style.css"><body style="margin:0;background:#e4eaf3">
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
      headless: true, pipe: true, defaultViewport: { width: 1440, height: 860, deviceScaleFactor: 2 }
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
      const date = match[1] > snapshotDate.slice(0, 10) ? snapshotDate.slice(0, 10) : match[1];
      const rows = Array.from({ length: Number(date.slice(8)) }, (_, i) => sampleRow(`${date.slice(0, 8)}${String(i + 1).padStart(2, '0')}`));
      await request.respond({ status: 200, contentType: 'text/csv', headers: { 'Access-Control-Allow-Origin': origin }, body: Buffer.concat([header, Buffer.from(rows.join('\r\n'))]) });
    });
    await page.goto(origin, { waitUntil: 'networkidle0' });
    await page.click('#btn-show-graph');
    const idle = () => page.waitForFunction(() => document.querySelector('#mf-modal-fetch') && !document.querySelector('#mf-modal-fetch').disabled);
    const click = async (action, value) => { await page.click(`[data-action="${action}"]${value === undefined ? '' : `[data-value="${value}"]`}`); await idle(); };
    const theme = async target => {
      if (await page.$eval('.mf-dialog', el => el.closest('[data-theme]').dataset.theme) !== target) await click('toggleTheme');
      await page.waitForSelector(`.mf-overlay[data-theme="${target}"] .mf-dialog`);
    };
    const capture = async (name, roles) => {
      await page.mouse.move(0, 0);
      const layout = await page.$eval('.mf-dialog', async el => {
        await document.fonts.ready;
        el.scrollTop = 0;
        const chart = Chart.getChart('mf-chart');
        const amounts = [];
        const ctx = chart.ctx;
        const strokeText = ctx.strokeText;
        ctx.strokeText = function (text, ...args) { amounts.push(text); return strokeText.call(this, text, ...args); };
        try { chart.update('none'); } finally { ctx.strokeText = strokeText; }
        await new Promise(requestAnimationFrame);
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius);
        return {
          width: el.clientWidth, height: el.clientHeight, scrollWidth: el.scrollWidth, scrollHeight: el.scrollHeight,
          radius: `${100 * radius / el.offsetWidth}% / ${100 * radius / el.offsetHeight}%`,
          theme: el.closest('[data-theme]').dataset.theme,
          roles: chart.data.datasets.map(s => s.seriesType), labels: chart.data.labels,
          amounts,
          totals: chart.data.datasets.find(s => s.seriesType === 'actual')?.data
        };
      });
      assert.ok(layout.scrollHeight <= layout.height + 1 && layout.scrollWidth <= layout.width + 1,
        `${name}: dialog needs ${layout.scrollWidth}×${layout.scrollHeight}, visible ${layout.width}×${layout.height}`);
      assert.deepEqual(layout.roles, roles, name);
      if (name === screenshots[0]) {
        assert.deepEqual(layout.amounts.map(label => label.replaceAll(',', '')).sort(), amounts.map(v => Math.round(v / 10000) + '万').sort(), 'All 13 monthly labels must be drawn');
      }
      if (name === screenshots[3]) {
        assert.equal(layout.labels.length, 30);
        assert.equal(layout.labels[0], '2026-09-01');
      } else {
        assert.deepEqual(layout.labels, dates.map(time => new Date(time).toISOString().slice(0, 10)), name);
        if (layout.totals) assert.deepEqual(layout.totals, amounts, name);
      }
      const png = await (await page.$('.mf-dialog')).screenshot();
      captures.push({ name, theme: layout.theme, radius: layout.radius, src: 'data:image/png;base64,' + Buffer.from(png).toString('base64') });
    };
    await idle(); await click('period', '1');
    await theme('light');
    await page.select('#mf-select-day', '12'); await idle(); await capture(screenshots[0], ['actual']);
    // Let the real responsive chart sample its labels at a narrower width for the small tile.
    const desktop = page.viewport();
    await page.setViewport({ ...desktop, width: 680, height: 732 });
    await page.waitForFunction(() => Chart.getChart('mf-chart').width <= innerWidth);
    const chart = await (await page.$('#mf-chart')).screenshot();
    captures[0].chart = 'data:image/png;base64,' + Buffer.from(chart).toString('base64');
    await page.setViewport(desktop);
    await page.waitForFunction(() => Chart.getChart('mf-chart').width > 1000);
    await click('mode', 'stacked'); await capture(screenshots[1], ['category', 'category', 'category']);
    await theme('dark');
    await click('mode', 'difference'); await capture(screenshots[2], ['difference']);
    await click('mode', 'total'); await click('granularity', 'daily');
    await click('monthNumber', '9'); await page.select('#mf-ma-days', '20'); await idle();
    await capture(screenshots[3], ['actual', 'average']);
    await click('period', '1'); await page.select('#mf-ma-days', '0'); await idle();
    await theme('light');
    await page.click('#mf-chart-year-compare-check'); await idle();
    await page.click('.mf-export summary');
    await page.waitForSelector('.mf-export [data-action="copyImage"]', {visible: true});
    await capture(screenshots[4], ['actual', 'previous']);
    assert.deepEqual(errors, [], 'No unexpected network requests or script errors');
    assert.equal(await page.$('#mf-prediction'), null);
    const artwork = await sharp(path.join(repo, 'src/assets/icon.svg')).resize(96, 96).png().toBuffer();
    await sharp(artwork).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(path.join(out, 'store-icon-128.png'));
    await fs.copyFile(path.join(out, 'store-icon-128.png'), path.join(repo, 'src/assets/icon128.png'));
    await page.goto(`${origin}/generator.html`, { waitUntil: 'networkidle0' });
    await page.evaluate(captures => {
      const copy = [
        '毎月12日の資産総額と、過去1年の増減を表示しています。',
        '「内訳」では、預金・現金、投資信託、株式の推移を確認できます。',
        '毎月12日の資産総額を前月の12日と比べています。増減額には入出金も含みます。',
        '9月の資産総額と20日移動平均を重ねた日次グラフです。',
        '前年と比較したグラフは「エクスポート」から画像としてコピーできます。'
      ];
      captures.forEach((capture, i) => {
        const section = document.createElement('section');
        section.className = 'asset screenshot'; section.id = 'shot-' + i;
        section.dataset.theme = capture.theme;
        section.innerHTML = '<div class="screen"><img alt="架空データを表示した拡張機能"></div><footer><p data-text></p><span data-text>サンプルデータ</span></footer>';
        section.querySelector('p').textContent = copy[i];
        section.querySelector('img').src = capture.src;
        section.querySelector('img').style.borderRadius = capture.radius;
        document.body.append(section);
      });
      document.querySelector('.small .product').src = captures[0].chart;
      document.querySelector('.marquee .product').src = captures[0].src;
      document.querySelector('.marquee .product').style.borderRadius = captures[0].radius;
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
    assert.deepEqual(errors, [], 'No unexpected requests or errors while composing the assets');
    await fs.writeFile(path.join(out, 'asset-manifest.json'), JSON.stringify({ version: manifest.version, sampleDate: snapshotDate, data: 'synthetic', screenshots, icon: 'store-icon-128.png', promos: ['promo-small-440x280.png', 'promo-marquee-1400x560.png'] }, null, 2) + '\n');
    const listing = await fs.readFile(path.join(repo, 'CHROMEWEBSTORE.md'), 'utf8');
    const description = listing.match(/\*\*Detailed Description\*\*\s*([\s\S]*?)\s*\*\*Category\*\*/)?.[1];
    assert.ok(description, 'Missing store description in CHROMEWEBSTORE.md');
    await fs.writeFile(path.join(out, 'description-ja.txt'), description + '\n');
    console.log(`Generated 5 screenshots, store icon, 2 promotional images and description for v${manifest.version} in release/store-assets/`);
  } finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
