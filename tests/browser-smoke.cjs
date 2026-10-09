// Browser module smoke check. Chromium policy blocks unpacked extensions, so this
// serves the unchanged debug build with a small chrome.runtime/storage adapter.
// It uses synthetic data and does not validate native extension permissions/storage.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const repo = path.resolve(__dirname, '..');
const puppeteer = require(path.join(repo, 'design-assets/node_modules/puppeteer'));

(async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'moneyforward-smoke-'));
  const extension = path.join(repo, 'debug/moneyforward-asset-graph');
  let browser;
  const errors = [];
  const blocked = [];
  const requests = [];
  let failureMonth = null;
  const totalForDate = date => { const d = Date.parse(date) / 86400000; return Math.round(6000000 + (d - 18000) * 2600 + Math.sin(d / 35) * 175000 + Math.cos(d / 9) * 38000); };
  const expectedAverage = (date, days) => Math.round(Array.from({length: days}, (_, i) => totalForDate(new Date(Date.parse(date) - i * 86400000).toISOString().slice(0, 10))).reduce((a, b) => a + b, 0) / days);
  try {
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium', headless: true, pipe: true,
      userDataDir: path.join(temporary, 'profile'),
      env: {...process.env, XDG_CONFIG_HOME: temporary, XDG_CACHE_HOME: temporary},
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
      defaultViewport: {width: 1440, height: 1000}
    });
    await browser.defaultBrowserContext().overridePermissions('https://moneyforward.com', ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.emulateTimezone('Asia/Tokyo');
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !(message.text().includes('503') && message.location().url?.includes('/bs/history/list/2024-02'))) errors.push({text: message.text(), location: message.location()});
    });
    const cdp = await page.createCDPSession();
    await cdp.send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: temporary});
    await page.setRequestInterception(true);
    page.on('request', async request => {
      const url = request.url();
      if (/^(chrome-extension:|data:|blob:)/.test(url)) return void request.continue();
      if (url === 'https://moneyforward.com/bs/history') {
        return void request.respond({status: 200, contentType: 'text/html', body:
          `<!doctype html><html lang="ja"><head><meta charset="UTF-8"><title>Onboarding fixture</title>
          <link rel="stylesheet" href="/__onboarding__/style.css"></head><body style="margin:0;background:#e7ecf1"><div style="padding:30px;color:#607087;font:18px sans-serif">MoneyForward Asset Graph · 動作確認用データ</div>
          <script>
            const values = {};
            window.chrome ??= {};
            chrome.runtime = {getURL: file => new URL('/__onboarding__/' + file, location.origin).href, getManifest: () => ({version:'2.9.0'})};
            chrome.storage = {local: {
              get: async key => key === null ? {...values} : {[key]: values[key]},
              set: async entries => Object.assign(values, entries),
              remove: async keys => keys.forEach(key => delete values[key])
            }};
          </script><script src="/__onboarding__/src/assets/chart.min.js"></script>
          <script src="/__onboarding__/loader.js"></script></body></html>`});
      }
      const assetPrefix = 'https://moneyforward.com/__onboarding__/';
      if (url.startsWith(assetPrefix)) {
        const file = path.resolve(extension, new URL(url).pathname.slice('/__onboarding__/'.length));
        assert.ok(file.startsWith(extension + path.sep));
        return void request.respond({status: 200,
          contentType: file.endsWith('.css') ? 'text/css' : 'text/javascript', body: await fs.readFile(file)});
      }
      const csvMatch = /^https:\/\/moneyforward\.com\/bs\/history\/list\/(\d{4}-\d{2}-\d{2})\/monthly\/csv$/.exec(url);
      if (csvMatch) {
        const date = csvMatch[1];
        const [year, month, days] = date.split('-').map(Number);
        requests.push(date.slice(0, 7));
        if (date.startsWith(failureMonth || 'impossible')) return void request.respond({status: 503, body: 'unavailable'});
        const rows = Array.from({length: days}, (_, index) => {
          const day = index + 1;
          const total = totalForDate(`${date.slice(0, 8)}${String(day).padStart(2, '0')}`);
          return `${date.slice(0, 8)}${String(day).padStart(2, '0')},${total},${Math.round(total * .32)},${total - Math.round(total * .32)}`;
        });
        await new Promise(resolve => setTimeout(resolve, 30));
        return void request.respond({status: 200, contentType: 'text/csv', body: 'Date,Total,Cash,Stocks\r\n' + rows.join('\r\n')});
      }
      if (url === 'https://moneyforward.com/favicon.ico') return void request.respond({status: 204});
      blocked.push(url);
      return void request.abort();
    });
    await page.goto('https://moneyforward.com/bs/history', {waitUntil: 'networkidle0'});
    await page.waitForSelector('#mf-extension-panel');
    await page.click('#btn-show-graph');
    const idle = () => page.waitForFunction(() => document.querySelector('#mf-modal-fetch') && !document.querySelector('#mf-modal-fetch').disabled);
    const click = async (type, value) => { await page.click(`[data-action="${type}"]${value === undefined ? '' : `[data-value="${value}"]`}`); await idle(); };
    const graph = () => page.evaluate(() => {
      const c = Chart.getChart('mf-chart');
      return {id: c.id, labels: c.data.labels, type: c.config.type, datasets: c.data.datasets.map(d => ({label: d.label, role: d.seriesType, data: d.data}))};
    });
    await idle();
    assert.deepEqual(await page.$$eval('[data-action="period"]', buttons => buttons.map(button => button.textContent)), ['1年', '3年', '5年', '10年', '全期間']);
    assert.deepEqual(await page.$$eval('[data-action="ma"]', buttons => buttons.map(button => button.textContent)), ['なし', '10日', '20日', '1ヶ月', '3ヶ月']);
    await click('period', '1');
    await click('ma', '20');
    let result = await graph();
    assert.equal(result.datasets[1].data.at(-1), expectedAverage(result.labels.at(-1), 20));
    assert.ok(result.labels.length >= 12 && result.labels.length <= 13);
    // Capture the actual built UI before expanding advanced controls.
    await page.screenshot({path: path.join(repo, 'debug/design-desktop.png')});
    const id = result.id;
    await click('mode', 'stacked');
    result = await graph();
    assert.equal(result.id, id, 'line chart reused');
    assert.equal(result.datasets.at(-1).data.at(-1), expectedAverage(result.labels.at(-1), 20));
    assert.equal(await page.evaluate(() => { const c = Chart.getChart('mf-chart'); return c.getDatasetMeta(0).yScale === c.getDatasetMeta(2).yScale; }), true, 'MA uses the same amount axis and a separate stack');
    await click('mode', 'total');
    await click('granularity', 'daily');
    await page.select('#mf-daily-year', '2024'); await idle();
    await click('monthNumber', '1');
    for (const [value, label, days] of [['10', '10日', 10], ['20', '20日', 20], ['30', '1ヶ月', 30], ['90', '3ヶ月', 90]]) {
      await click('ma', value);
      result = await graph();
      assert.equal(result.labels.length, 31);
      assert.equal(result.datasets[1].label, label + '移動平均');
      assert.equal(result.datasets[1].data[0], expectedAverage('2024-01-01', days));
      assert.equal(result.datasets[1].data.at(-1), expectedAverage('2024-01-31', days));
    }
    await click('refresh');
    assert.equal((await graph()).datasets[1].data[0], expectedAverage('2024-01-01', 90));
    const download = async () => {
      for (const file of await fs.readdir(temporary)) if (file.endsWith('.csv')) await fs.unlink(path.join(temporary, file));
      await page.click('.mf-export summary'); await page.click('[data-action="csv"]');
      let downloaded;
      for (let attempt = 0; attempt < 100; attempt++) {
        downloaded = (await fs.readdir(temporary)).find(file => file.endsWith('.csv'));
        if (downloaded) break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.ok(downloaded);
      return fs.readFile(path.join(temporary, downloaded), 'utf8');
    };
    const csv = await download();
    await page.click('.mf-export summary'); await page.click('[data-action="copyData"]');
    await page.waitForFunction(() => document.querySelector('#mf-status').textContent === 'CSVをコピーしました');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), csv.slice(1));
    await page.click('.mf-export summary'); await page.click('[data-action="copyImage"]');
    await page.waitForFunction(() => document.querySelector('#mf-status').textContent === 'グラフ画像をコピーしました');
    assert.equal(await page.evaluate(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), true);
    assert.equal(csv.charCodeAt(0), 0xfeff); assert.equal(csv.trim().split('\n').length, 32); assert.ok(!csv.includes('2023-'));
    const rect = await page.evaluate(() => { const c = Chart.getChart('mf-chart'), r = c.canvas.getBoundingClientRect(); return {x:r.left+c.chartArea.left,y:r.top+c.chartArea.top+20,width:c.chartArea.right-c.chartArea.left}; });
    await page.mouse.move(rect.x + rect.width * .2, rect.y); await page.mouse.down(); await page.mouse.move(rect.x + rect.width * .7, rect.y, {steps: 8}); await page.mouse.up();
    assert.equal(await page.$eval('#mf-zoom-reset', b => b.hidden), false);
    assert.equal(await download(), csv, 'zoom does not change exported observations');
    await click('summary');
    assert.equal(await page.$$eval('#mf-summary-table tbody tr', rows => rows.length), 1);
    await page.keyboard.press('Escape');
    assert.ok(await page.$('#mf-chart'), 'first Escape resets zoom');
    assert.equal(await page.$eval('#mf-zoom-reset', b => b.hidden), true);
    await click('summary');
    await page.evaluate(() => { document.querySelector('[data-action="monthNumber"][data-value="2"]').click(); document.querySelector('[data-action="monthNumber"][data-value="3"]').click(); });
    await idle(); result = await graph(); assert.equal(result.labels[0], '2024-03-01');
    await click('mode', 'difference'); assert.equal((await graph()).type, 'bar');
    assert.equal(await page.$eval('[data-action="ma"][data-value="0"]', button => button.getAttribute('aria-pressed')), 'true');
    await click('ma', '20'); assert.equal((await graph()).type, 'line');
    // Failed preceding month leaves actuals visible and MA gaps explicit.
    failureMonth = '2024-02'; await click('refresh');
    result = await graph(); assert.equal(result.labels.length, 31); assert.equal(result.datasets[1].data[0], null);
    assert.match(await page.$eval('#mf-status', element => element.textContent), /2024-02/);
    failureMonth = null; await click('refresh');
    await click('period', '1');
    await click('advanced');
    await page.select('#mf-period-kind', 'year'); await idle();
    await page.select('#mf-select-year', '2024'); await idle();
    assert.equal((await graph()).labels.length, 12);
    await page.select('#mf-period-kind', 'range'); await idle();
    await page.evaluate(() => {
      const start = document.querySelector('#mf-input-start'), end = document.querySelector('#mf-input-end');
      start.value = '2024-01-01'; start.dispatchEvent(new Event('change', {bubbles:true}));
      end.value = '2024-01-03'; end.dispatchEvent(new Event('change', {bubbles:true}));
    }); await idle();
    await page.select('#mf-select-day', 'all'); await idle();
    assert.deepEqual((await graph()).labels, ['2024-01-01','2024-01-02','2024-01-03']);
    assert.match(await page.$eval('#mf-status', element => element.textContent), /3件の実績/);
    await page.select('#mf-select-day', 'last'); await idle();
    await click('period', '1'); await page.click('#mf-prediction'); await idle();
    assert.equal((await graph()).datasets.filter(d => d.role === 'forecast').length, 3);
    await page.click('#mf-prediction'); await idle(); await click('advanced');
    // Settings persist to Chrome storage and update the existing chart.
    const beforeTheme = (await graph()).id;
    await click('settings'); await page.click('#mf-dark-mode-toggle'); await page.click('#mf-settings-save');
    await page.waitForSelector('.mf-settings-overlay', {hidden:true});
    assert.equal((await graph()).id, beforeTheme);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-action')), 'settings');
    assert.equal(await page.$eval('.mf-overlay', element => element.dataset.theme), 'light');
    await page.screenshot({path:path.join(repo,'debug/design-light.png')});
    await click('settings'); await page.click('#mf-dark-mode-toggle'); await page.click('#mf-settings-save');
    await page.waitForSelector('.mf-settings-overlay', {hidden:true});
    await page.focus('#mf-modal-close'); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.querySelector('.mf-dialog').contains(document.activeElement)), true);
    await page.setViewport({width:390,height:844});
    await page.screenshot({path:path.join(repo,'debug/design-mobile.png')});
    assert.equal(await page.$eval('.mf-dialog', element => element.scrollWidth <= element.clientWidth + 1), true, 'mobile has no horizontal overflow');
    await page.setViewport({width:1440,height:1000});
    // Bad date order and empty valid data are distinct, with a usable recovery path.
    await click('advanced'); await page.select('#mf-period-kind', 'range'); await idle();
    await page.evaluate(() => { const el=document.querySelector('#mf-input-start'); el.value='2025-01-01'; el.dispatchEvent(new Event('change',{bubbles:true})); }); await idle();
    assert.match(await page.$eval('#mf-status', el=>el.textContent), /開始日/);
    await click('period', '1'); await click('advanced');
    // Closing cancels a pending request; reopening has one active chart and valid focus.
    await page.evaluate(() => { document.querySelector('#mf-modal-fetch').click(); document.querySelector('#mf-modal-close').click(); });
    assert.equal(await page.$('#mf-chart'), null);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-show-graph');
    await page.click('#btn-show-graph'); await idle();
    assert.equal(await page.evaluate(() => Object.keys(Chart.instances).length), 1);
    await page.click('[data-action="close"]'); assert.equal(await page.evaluate(() => Object.keys(Chart.instances).length), 0);
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    console.log('PASS: periods preserved, reusable charts, zoom/CSV, themes/mobile, range, predictions, cancel/close;  4 MA periods; month-end versus daily calculations; stacked labels; prior-year history; daily refresh; CSV scope; latest month selection; difference mode. Browser uses synthetic data and storage adapter.');
  } catch (error) {
    if (browser) { const pages = await browser.pages(); const page = pages.at(-1); console.error('Browser failure details:', await page.evaluate(() => document.querySelector('#mf-status')?.textContent), errors); }
    throw error;
  } finally {
    if (browser) await browser.close();
    await fs.rm(temporary, {recursive: true, force: true});
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
