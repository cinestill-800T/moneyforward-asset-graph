// Browser module smoke check. Chromium policy blocks unpacked extensions, so this
// serves the unchanged debug build with a small chrome.runtime/storage adapter.
// It uses synthetic data and does not validate native extension permissions/storage.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { existsSync } = require('node:fs');
const repo = path.resolve(__dirname, '..');
const puppeteer = require(path.join(repo, 'design-assets/node_modules/puppeteer'));

(async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'moneyforward-smoke-'));
  const extension = path.join(repo, 'debug/moneyforward-asset-graph');
  const manifest = JSON.parse(await fs.readFile(path.join(extension, 'manifest.json'), 'utf8'));
  let browser;
  const errors = [];
  const expectedFailures = new Set();
  const blocked = [];
  const requests = [];
  let failureMonth = null;
  const omittedDates = new Set();
  const totalForDate = date => { const d = Date.parse(date) / 86400000; return Math.round(6000000 + (d - 18000) * 2600 + Math.sin(d / 35) * 175000 + Math.cos(d / 9) * 38000); };
  const expectedAverage = (date, days) => Math.round(Array.from({length: days}, (_, i) => totalForDate(new Date(Date.parse(date) - i * 86400000).toISOString().slice(0, 10))).reduce((a, b) => a + b, 0) / days);
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.MF_CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), headless: true, pipe: true,
      userDataDir: path.join(temporary, 'profile'),
      env: {...process.env, XDG_CONFIG_HOME: temporary, XDG_CACHE_HOME: temporary},
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
      defaultViewport: {width: 1440, height: 1000}
    });
    await browser.defaultBrowserContext().overridePermissions('https://moneyforward.com', ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(() => {
      window.pointTexts = [];
      const strokeText = CanvasRenderingContext2D.prototype.strokeText;
      CanvasRenderingContext2D.prototype.strokeText = function(text, ...args) {
        window.pointTexts.push(text);
        return strokeText.call(this, text, ...args);
      };
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, x, y, ...args) {
        if (window.copyTexts && !this.canvas.isConnected) {
          const metrics = this.measureText(text);
          const scaleX = args[0] < metrics.width ? args[0] / metrics.width : 1;
          const transform = this.getTransform();
          const start = transform.transformPoint({x: x - metrics.actualBoundingBoxLeft * scaleX, y: y - metrics.actualBoundingBoxAscent});
          const end = transform.transformPoint({x: x + metrics.actualBoundingBoxRight * scaleX, y: y + metrics.actualBoundingBoxDescent});
          const style = document.createElement('span').style;
          style.font = this.font;
          window.copyTexts.push({text, fontSize: style.fontSize, fontWeight: style.fontWeight, color: this.fillStyle,
            left: start.x, top: start.y, right: end.x, bottom: end.y});
        }
        return fillText.call(this, text, x, y, ...args);
      };
    });
    page.setDefaultTimeout(15000);
    await page.emulateTimezone('Asia/Tokyo');
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      if (message.text().includes('503') && expectedFailures.delete(message.location().url)) return;
      errors.push({text: message.text(), location: message.location()});
    });
    const cdp = await browser.target().createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: temporary, eventsEnabled: true});
    let downloadState;
    cdp.on('Browser.downloadProgress', event => { downloadState = event.state; });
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
            chrome.runtime = {getURL: file => new URL('/__onboarding__/' + file, location.origin).href, getManifest: () => (${JSON.stringify(manifest)})};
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
        if (date.startsWith(failureMonth || 'impossible')) {
          expectedFailures.add(url);
          return void request.respond({status: 503, body: 'unavailable'});
        }
        const rows = Array.from({length: days}, (_, index) => {
          const day = index + 1;
          const total = totalForDate(`${date.slice(0, 8)}${String(day).padStart(2, '0')}`);
          return `${date.slice(0, 8)}${String(day).padStart(2, '0')},${total},${Math.round(total * .32)},${total - Math.round(total * .32)}`;
        });
        await new Promise(resolve => setTimeout(resolve, 30));
        return void request.respond({status: 200, contentType: 'text/csv', body: 'Date,Total,Cash,Stocks\r\n' + rows.filter(row => !omittedDates.has(row.slice(0, 10))).join('\r\n')});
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
    const selectMA = async value => {
      assert.deepEqual(await page.select('#mf-ma-days', value), [value]);
      await idle();
    };
    const assertGraphLayout = async () => {
      // Chart.js resizes on the next animation frame after a viewport change.
      await page.waitForFunction(() => {
        const chart = Chart.getChart('mf-chart');
        const stage = chart?.canvas.parentElement;
        return stage && Math.abs(chart.width - stage.clientWidth) <= 1 && Math.abs(chart.height - stage.clientHeight) <= 1;
      }, {timeout: 5000});
      const layout = await page.evaluate(() => {
        const chart = document.querySelector('#mf-chart').getBoundingClientRect();
        const total = document.querySelector('#mf-total-value').getBoundingClientRect();
        const controls = ['#mf-select-day', '#mf-ma-days', '[data-action="granularity"]', '#mf-details-toggle'];
        return {
          totalAboveChart: total.height > 0 && total.bottom <= chart.top && chart.height > 0,
          misplaced: controls.filter(selector => {
            const el = document.querySelector(selector);
            if (!el?.checkVisibility() || el.disabled) return true;
            const r = el.getBoundingClientRect();
            return r.top < chart.bottom - 1 || r.left < 0 || r.right > innerWidth || !r.width || !r.height;
          })
        };
      });
      assert.ok(layout.totalAboveChart, 'asset total is above the chart');
      assert.deepEqual(layout.misplaced, [], 'monthly controls are visible below the chart, outside advanced settings');
    };
    const graph = () => page.evaluate(() => {
      const c = Chart.getChart('mf-chart');
      return {id: c.id, labels: c.data.labels, type: c.config.type, datasets: c.data.datasets.map(d => ({label: d.label, role: d.seriesType, data: d.data}))};
    });
    const compare = '#mf-chart-year-compare-check';
    const assertComparisonDisabled = async () => {
      assert.ok(await page.$eval(compare, el => el.disabled && !el.checked));
      assert.ok(!(await graph()).datasets.some(d => d.role === 'previous'));
    };
    const enableComparison = async (previousDate = date => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`) => {
      const before = await graph();
      const balances = () => page.$$eval('#mf-total-value, #mf-change-value, #mf-change-percent', els => els.map(el => el.textContent));
      const totals = await balances();
      await page.click(compare); await idle();
      assert.ok(await page.$eval(compare, el => el.checked && !el.disabled));
      const after = await graph();
      assert.deepEqual(after.labels, before.labels);
      assert.deepEqual(after.datasets.find(d => d.role === 'actual').data, before.labels.map(totalForDate));
      assert.deepEqual(after.datasets.find(d => d.role === 'previous').data, before.labels.map(date => totalForDate(previousDate(date))));
      assert.deepEqual(await balances(), totals, 'previous year does not change the displayed balances');
    };
    const amountLabel = (value, difference = false) => {
      const text = Math.abs(value) >= 100000000 ? (value / 100000000).toFixed(1) + '億'
        : Math.abs(value) >= 10000 ? (value / 10000).toLocaleString('ja-JP', {maximumFractionDigits: 0}) + '万' : value.toLocaleString('ja-JP');
      return difference && value > 0 ? '+' + text : text;
    };
    const assertPointAmounts = async ({ allPoints = false } = {}) => {
      const {first, last, drawn} = await page.evaluate(() => {
        const c = Chart.getChart('mf-chart');
        c.resize();
        window.pointTexts = [];
        c.update('none');
        return {first:Math.ceil(c.scales.x.min), last:Math.floor(c.scales.x.max), drawn:window.pointTexts};
      });
      const chart = await graph();
      if (allPoints) {
        const actual = chart.datasets.find(d => d.role === 'actual');
        assert.equal(actual.data.length, 13, 'a rolling year with monthly closing balances has 13 observations');
        assert.deepEqual(drawn.slice().sort(), actual.data.map(value => amountLabel(value)).sort(),
          'all 13 monthly amounts are drawn, including repeated rounded values');
      }
      for (const dataset of chart.datasets.filter(d => ['actual', 'category', 'difference'].includes(d.role))) {
        const latest = dataset.data.slice(first, last + 1).filter(Number.isFinite).at(-1);
        assert.ok(drawn.includes(amountLabel(latest, dataset.role === 'difference')), 'last visible point amount is drawn on the canvas');
      }
      await page.$eval('#mf-chart', el => el.scrollIntoView({block:'center'}));
      const point = await page.evaluate(() => {
        const c = Chart.getChart('mf-chart'), i = Math.floor((c.scales.x.min + c.scales.x.max) / 2);
        const element = c.getDatasetMeta(0).data[i], r = c.canvas.getBoundingClientRect();
        return {x:r.left+element.x, y:r.top+element.y, date:c.data.labels[i], amount:c.data.datasets[0].data[i]};
      });
      await page.mouse.move(0, 0);
      await page.mouse.move(point.x, point.y);
      await page.waitForFunction(() => Chart.getChart('mf-chart').tooltip.opacity > 0);
      const tooltip = await page.evaluate(() => {
        const t = Chart.getChart('mf-chart').tooltip;
        return {title:t.title, lines:t.body.flatMap(body => body.lines)};
      });
      assert.deepEqual(tooltip.title, [point.date]);
      const yen = (point.amount < 0 ? '−' : '') + '¥' + Math.abs(point.amount).toLocaleString('ja-JP');
      assert.ok(tooltip.lines.some(line => line.includes(yen)), 'tooltip shows exact yen amount');
      await page.mouse.move(0, 0);
    };
    const assertImageCopy = async (saveExample = false) => {
      await page.evaluate(() => { window.copyTexts = []; });
      await page.click('.mf-export summary'); await page.click('[data-action="copyImage"]');
      await page.waitForFunction(() => document.querySelector('#mf-status').textContent === 'グラフ画像をコピーしました');
      const image = await page.evaluate(async saveExample => {
        const [item] = await navigator.clipboard.read();
        const blob = await item.getType('image/png');
        const bitmap = await createImageBitmap(blob);
        const chart = document.querySelector('#mf-chart');
        const headerHeight = bitmap.height - chart.height;
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        const header = context.getImageData(0, 0, canvas.width, Math.max(1, headerHeight)).data;
        const graphPixels = context.getImageData(0, headerHeight, chart.width, chart.height).data;
        const original = chart.getContext('2d').getImageData(0, 0, chart.width, chart.height).data;
        // Fully opaque chart pixels must survive compositing with the export background.
        const copiedColors = new Uint32Array(graphPixels.buffer);
        const originalColors = new Uint32Array(original.buffer);
        const chartMatches = originalColors.some((_, i) => original[4 * i + 3] === 255)
          && originalColors.every((color, i) => original[4 * i + 3] < 255 || color === copiedColors[i]);
        const runs = window.copyTexts;
        const findRun = selector => runs.find(run => run.text === document.querySelector(selector).textContent);
        window.copyTexts = null;
        return {
          headerHeight, width: canvas.width, sameWidth: canvas.width === chart.width, chartMatches,
          headerHasContent: header.some((value, i) => value !== header[i % 4]),
          total: findRun('#mf-total-value'), period: findRun('#mf-period-label'), dates: findRun('#mf-period-dates'),
          note: document.querySelector('#mf-change-note').hidden ? null : findRun('#mf-change-note'),
          drawnText: runs.map(run => run.text).join(''),
          expectedText: [...document.querySelectorAll('.mf-total .mf-eyebrow, #mf-total-value, .mf-change .mf-eyebrow, #mf-change-value, #mf-change-percent, #mf-change-note:not([hidden]), #mf-period-label, #mf-period-dates')].map(el => el.textContent),
          png: saveExample ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null
        };
      }, saveExample);
      assert.ok(image.sameWidth && image.headerHeight > 0 && image.headerHasContent, 'PNG contains a visible header above the chart');
      assert.ok(image.chartMatches, 'PNG preserves the displayed chart at its original resolution');
      for (const text of image.expectedText) assert.ok(image.drawnText.includes(text), `PNG header includes ${text}`);
      assert.doesNotMatch(image.drawnText, /抽出日|詳細設定|エクスポート|月末（最終データ）/);
      const {period, total, dates} = image;
      assert.equal(period.fontSize, total.fontSize, 'period label uses the asset total font size');
      assert.equal(period.fontWeight, total.fontWeight, 'period label uses the asset total font weight');
      assert.equal(period.color, total.color, 'period label uses the asset total color');
      assert.ok(period.bottom <= dates.top, 'date range is below the period label without overlap');
      for (const run of [period, dates, image.note].filter(Boolean)) {
        assert.ok(run.left >= 0 && run.right <= image.width && run.top >= 0 && run.bottom <= image.headerHeight,
          `entire text fits in PNG header: ${run.text}`);
      }
      if (saveExample) await fs.writeFile(path.join(repo, 'debug/graph-copy.png'), Buffer.from(image.png));
      return period;
    };
    await idle();
    await assertGraphLayout();
    assert.equal(await page.$eval('[data-action="period"][aria-pressed="true"]', el => el.dataset.value), '10');
    assert.equal(await page.$eval('#mf-select-day', el => el.checkVisibility()), true, 'day selection is visible without advanced settings');
    assert.equal(await page.$eval('#mf-select-day', el => el.value), await page.evaluate(() => String(new Date().getDate())), 'default extraction is today’s day');
    assert.deepEqual(await page.$$eval('[data-action="period"]', buttons => buttons.map(button => button.textContent)), ['今年', '1年', '3年', '5年', '10年', '全期間']);
    assert.deepEqual(await page.$$eval('#mf-ma-days[data-field="ma"] option', options => options.map(o => [o.value, o.textContent])),
      [['0', 'なし'], ['10', '10日'], ['20', '20日'], ['30', '1ヶ月'], ['90', '3ヶ月']]);
    const { addDays } = await import('../src/domain/dates.js');
    const { currency, signedCurrency, percent } = await import('../src/ui/shared.js');
    const current = await page.evaluate(() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    });
    const yearStart = `${current.slice(0, 4)}-01-01`;
    const assertYearChange = async latestDate => {
      const start = totalForDate(yearStart), latest = totalForDate(latestDate);
      assert.equal(await page.$eval('#mf-total-value', el => el.textContent), currency(latest));
      assert.equal(await page.$eval('#mf-change-value', el => el.textContent), signedCurrency(latest - start));
      assert.equal(await page.$eval('#mf-change-percent', el => el.textContent), percent((latest - start) / start * 100));
    };
    await page.select('#mf-select-day', '7');
    await click('period', 'ytd');
    await assertComparisonDisabled();
    assert.equal(await page.$eval('[data-action="period"][data-value="ytd"]', el => el.getAttribute('aria-pressed')), 'true');
    assert.equal(await page.$eval('#mf-period-label', el => el.textContent), '今年');
    assert.equal(await page.$eval('#mf-period-dates', el => el.textContent), `${yearStart.replaceAll('-', '/')} — ${current.replaceAll('-', '/')}`);
    const monthlyDates = Array.from({length: Number(current.slice(5, 7))}, (_, i) => `${current.slice(0, 4)}-${String(i + 1).padStart(2, '0')}-07`);
    const yearDates = [...new Set([yearStart, ...monthlyDates.filter(date => date <= current), current])].sort();
    assert.deepEqual((await graph()).labels, yearDates, 'year to date adds both endpoints while preserving selected monthly dates');
    await assertYearChange(current);
    assert.equal(await page.$eval('#mf-change-note', el => el.hidden), true);
    await page.select('#mf-select-day', 'last');
    await assertYearChange(current);
    assert.equal((await graph()).labels[0], yearStart, 'month-end extraction retains the January 1 baseline');
    await page.select('#mf-select-day', '7');
    if (current !== yearStart) {
      omittedDates.add(current);
      await click('refresh');
      const previousDay = addDays(current, -1);
      assert.equal((await graph()).labels.at(-1), previousDay);
      await assertYearChange(previousDay);
      assert.ok((await page.$eval('#mf-change-note', el => el.textContent)).includes(previousDay.replaceAll('-', '/')));
      omittedDates.delete(current);
      omittedDates.add(yearStart);
      await click('refresh');
      assert.equal((await graph()).labels.includes(yearStart), false);
      assert.equal(await page.$eval('#mf-change-value', el => el.textContent), '—');
      assert.equal(await page.$eval('#mf-change-percent', el => el.textContent), '—');
      assert.match(await page.$eval('#mf-change-note', el => el.textContent), /1月1日/);
      await assertImageCopy();
      if (previousDay !== yearStart) {
        omittedDates.add(current);
        await click('refresh');
        assert.equal(await page.$eval('#mf-change-value', el => el.textContent), '—');
        const note = await page.$eval('#mf-change-note', el => el.textContent);
        assert.match(note, /1月1日/);
        assert.ok(note.includes(previousDay.replaceAll('-', '/')), 'missing baseline must not hide latest record date');
        await assertImageCopy();
      }
      omittedDates.clear();
      await click('refresh');
      await assertYearChange(current);
    }
    await click('period', '1');
    assert.equal(await page.$eval('#mf-select-day', el => el.value), '7');
    let extracted = await graph();
    assert.ok(extracted.labels.length >= 11);
    assert.ok(extracted.labels.every(date => date.endsWith('-07')), 'monthly observations use the selected day');
    await assertPointAmounts();
    await enableComparison();
    await page.click('.mf-export summary'); await page.click('[data-action="copyData"]');
    await page.waitForFunction(() => document.querySelector('#mf-status').textContent === 'CSVをコピーしました');
    const selectedCSV = await page.evaluate(() => navigator.clipboard.readText());
    const { parseCSV } = await import('../src/domain/csv.js');
    assert.deepEqual(parseCSV(selectedCSV).slice(1).map(row => row[0]).sort(), extracted.labels, 'CSV uses the same selected days');
    await page.click(compare); await idle();
    await selectMA('20');
    let result = await graph();
    assert.equal(result.datasets[1].data.at(-1), expectedAverage(result.labels.at(-1), 20));
    assert.ok(result.labels.length >= 12 && result.labels.length <= 13);
    // Capture the actual built UI before expanding advanced controls.
    await page.screenshot({path: path.join(repo, 'debug/design-desktop.png')});
    const id = result.id;
    await click('mode', 'stacked');
    await assertPointAmounts();
    result = await graph();
    assert.equal(result.id, id, 'line chart reused');
    assert.equal(result.datasets.at(-1).data.at(-1), expectedAverage(result.labels.at(-1), 20));
    assert.equal(await page.evaluate(() => { const c = Chart.getChart('mf-chart'); return c.getDatasetMeta(0).yScale === c.getDatasetMeta(2).yScale; }), true, 'MA uses the same amount axis and a separate stack');
    await click('mode', 'total');
    await click('granularity', 'daily');
    await page.select('#mf-daily-year', '2024'); await idle();
    await click('monthNumber', '1');
    await assertPointAmounts();
    for (const [value, label, days] of [['10', '10日', 10], ['20', '20日', 20], ['30', '1ヶ月', 30], ['90', '3ヶ月', 90]]) {
      await selectMA(value);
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
      downloadState = null;
      await page.click('.mf-export summary'); await page.click('[data-action="csv"]');
      for (let attempt = 0; attempt < 100; attempt++) {
        if (downloadState === 'completed' || downloadState === 'canceled') break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.equal(downloadState, 'completed', 'CSV download finishes before reading the file');
      const downloaded = (await fs.readdir(temporary)).find(file => file.endsWith('.csv'));
      assert.ok(downloaded);
      return fs.readFile(path.join(temporary, downloaded), 'utf8');
    };
    const csv = await download();
    await page.click('.mf-export summary'); await page.click('[data-action="copyData"]');
    await page.waitForFunction(() => document.querySelector('#mf-status').textContent === 'CSVをコピーしました');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), csv.slice(1));
    await assertImageCopy();
    assert.equal(csv.charCodeAt(0), 0xfeff); assert.equal(csv.trim().split('\n').length, 32); assert.ok(!csv.includes('2023-'));
    const rect = await page.evaluate(() => { const c = Chart.getChart('mf-chart'), r = c.canvas.getBoundingClientRect(); return {x:r.left+c.chartArea.left,y:r.top+c.chartArea.top+20,width:c.chartArea.right-c.chartArea.left}; });
    await page.mouse.move(rect.x + rect.width * .2, rect.y); await page.mouse.down(); await page.mouse.move(rect.x + rect.width * .7, rect.y, {steps: 8}); await page.mouse.up();
    assert.equal(await page.$eval('#mf-zoom-reset', b => b.hidden), false);
    await assertPointAmounts();
    assert.equal(await download(), csv, 'zoom does not change exported observations');
    await click('summary');
    assert.equal(await page.$$eval('#mf-summary-table tbody tr', rows => rows.length), 1);
    await page.keyboard.press('Escape');
    assert.ok(await page.$('#mf-chart'), 'first Escape resets zoom');
    assert.equal(await page.$eval('#mf-zoom-reset', b => b.hidden), true);
    await click('summary');
    await page.evaluate(() => { document.querySelector('[data-action="monthNumber"][data-value="2"]').click(); document.querySelector('[data-action="monthNumber"][data-value="3"]').click(); });
    await idle(); result = await graph(); assert.equal(result.labels[0], '2024-03-01');
    await enableComparison();
    await click('summary');
    assert.deepEqual(await page.$$eval('#mf-summary-table tbody th', cells => cells.map(cell => cell.textContent)), ['2024-03']);
    await click('summary');
    failureMonth = '2023-03'; await click('refresh');
    result = await graph();
    assert.deepEqual(result.datasets.find(d => d.role === 'actual').data, result.labels.map(totalForDate));
    assert.ok(!result.datasets.some(d => d.role === 'previous'));
    assert.match(await page.$eval('#mf-status', el => el.textContent), /2023-03/);
    failureMonth = null; await click('refresh');
    assert.ok((await graph()).datasets.some(d => d.role === 'previous'));
    await click('mode', 'difference'); assert.equal((await graph()).type, 'bar');
    await assertComparisonDisabled();
    await assertPointAmounts();
    assert.equal(await page.$eval('#mf-ma-days', select => select.value), '0');
    await selectMA('20'); assert.equal((await graph()).type, 'line');
    // Failed preceding month leaves actuals visible and MA gaps explicit.
    failureMonth = '2024-02'; await click('refresh');
    result = await graph(); assert.equal(result.labels.length, 31); assert.equal(result.datasets[1].data[0], null);
    assert.match(await page.$eval('#mf-status', element => element.textContent), /2024-02/);
    failureMonth = null; await click('refresh');
    await click('period', '1');
    assert.equal(await page.$eval('#mf-select-day', el => el.value), '7', 'day selection survives daily mode and period changes');
    await click('advanced');
    await page.select('#mf-period-kind', 'year'); await idle();
    await page.select('#mf-select-year', '2024'); await idle();
    assert.equal((await graph()).labels.length, 12);
    assert.deepEqual((await graph()).labels, Array.from({length:12}, (_, i) => `2024-${String(i + 1).padStart(2,'0')}-07`));
    assert.equal(await page.$eval('#mf-change-note', el => el.textContent), '比較日 2024/01/07 — 2024/12/07');
    assert.equal(await page.$eval('#mf-period-dates', el => el.textContent), '2024/01/01 — 2024/12/31');
    await assertImageCopy();
    await page.setViewport({width:390,height:844});
    await assertImageCopy();
    assert.equal(await page.$eval('.mf-dialog', el => el.scrollWidth <= el.clientWidth + 1), true);
    await page.setViewport({width:1440,height:1000});
    for (const day of ['1', '15', '28', '29', '30', '31']) {
      await page.select('#mf-select-day', day); await idle();
      const selected = await graph();
      assert.ok(selected.labels.length > 0);
      assert.ok(selected.labels.every(date => date.endsWith('-' + day.padStart(2,'0'))));
      if (day === '29') assert.ok(selected.labels.includes('2024-02-29'));
      if (day === '31') assert.equal(selected.labels.length, 7, 'missing 31st days are not replaced by month-end');
    }
    await page.select('#mf-select-day', 'last'); await idle();
    await enableComparison(date => date === '2024-02-29' ? '2023-02-28' : '2023' + date.slice(4));
    await page.select('#mf-select-day', '7'); await idle();
    await page.select('#mf-period-kind', 'range'); await idle();
    await assertComparisonDisabled();
    await page.evaluate(() => {
      const start = document.querySelector('#mf-input-start'), end = document.querySelector('#mf-input-end');
      start.value = '2024-01-01'; start.dispatchEvent(new Event('change', {bubbles:true}));
      end.value = '2024-01-03'; end.dispatchEvent(new Event('change', {bubbles:true}));
    }); await idle();
    await page.select('#mf-select-day', 'all'); await idle();
    assert.deepEqual((await graph()).labels, ['2024-01-01','2024-01-02','2024-01-03']);
    assert.equal(await page.$eval('#mf-change-note', el => el.hidden), true);
    assert.match(await page.$eval('#mf-status', element => element.textContent), /3件の実績/);
    await assertImageCopy();
    await page.select('#mf-select-day', '2');
    assert.equal(await page.$eval('#mf-change-note', el => el.textContent), '記録日 2024/01/02');
    assert.equal(await page.$eval('#mf-change-value', el => el.textContent), '—');
    await page.select('#mf-select-day', 'last'); await idle();
    await click('period', '1');
    assert.equal(await page.$('#mf-prediction'), null, 'prediction control has been removed');
    assert.equal(await page.$('#mf-forecast-note'), null, 'prediction note has been removed');
    result = await graph();
    assert.deepEqual(result.datasets.map(d => d.role), ['actual', 'average'], 'graph contains actuals and moving average only');
    assert.equal(result.labels.at(-1), current, 'graph ends at the latest observation');
    await assertPointAmounts({allPoints:true});
    await page.focus('#mf-chart');
    for (const [key, index] of [['Home', 0], ['ArrowRight', 1], ['ArrowLeft', 0], ['End', 12]]) {
      await page.keyboard.press(key);
      const reading = await page.$eval('#mf-chart-reading', el => el.textContent);
      assert.ok(reading.includes(result.labels[index]), key + ' selects the expected date');
      assert.ok(reading.includes('¥' + result.datasets[0].data[index].toLocaleString('ja-JP')), key + ' announces the exact amount');
    }
    await page.focus('#mf-theme-toggle');
    assert.equal(await page.$eval('#mf-chart-reading', el => el.textContent), '');
    // Settings persist to Chrome storage and update the existing chart.
    const beforeTheme = (await graph()).id;
    assert.equal(await page.$eval('#mf-advanced', el => el.hidden), false);
    await click('settings'); await page.click('#mf-dark-mode-toggle'); await page.click('#mf-settings-save');
    await page.waitForSelector('.mf-settings-overlay', {hidden:true});
    assert.equal((await graph()).id, beforeTheme);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-action')), 'settings');
    assert.equal(await page.$eval('.mf-overlay', element => element.dataset.theme), 'light');
    await click('advanced');
    await assertPointAmounts();
    await page.screenshot({path:path.join(repo,'debug/design-light.png')});
    const oneYearLabel = await assertImageCopy(true);
    assert.equal(oneYearLabel.text, '1年');
    assert.equal(oneYearLabel.fontSize, '44px', 'desktop one-year example uses the approved period label size');
    await click('advanced');
    await click('settings'); await page.click('#mf-dark-mode-toggle'); await page.click('#mf-settings-save');
    await page.waitForSelector('.mf-settings-overlay', {hidden:true});
    await click('advanced');
    assert.equal(await page.$eval('.mf-overlay', el => el.dataset.theme), 'dark');
    await page.focus('#mf-modal-close'); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.querySelector('.mf-dialog').contains(document.activeElement)), true);
    await page.setViewport({width:390,height:844});
    await assertGraphLayout();
    for (const theme of ['light', 'dark']) {
      await click('toggleTheme');
      await page.waitForSelector(`.mf-overlay[data-theme="${theme}"] .mf-dialog`);
      assert.equal(await page.$('.mf-settings-overlay'), null, 'toolbar switches theme directly');
      assert.equal((await graph()).id, beforeTheme, 'changing theme keeps the same chart');
      assert.equal(await page.evaluate(async () => (await chrome.storage.local.get('mf_settings_v1')).mf_settings_v1.dark), theme === 'dark');
    }
    await page.select('#mf-select-day', '7'); await idle();
    assert.deepEqual((await graph()).labels, extracted.labels, 'the same monthly observation dates are selected on mobile');
    await selectMA('10');
    result = await graph();
    assert.equal(result.datasets[1].data.at(-1), expectedAverage(result.labels.at(-1), 10));
    await page.select('#mf-select-day', 'last'); await idle();
    await selectMA('20');
    await click('period', 'ytd');
    await assertPointAmounts();
    await page.screenshot({path:path.join(repo,'debug/design-mobile.png')});
    await assertImageCopy();
    assert.equal(await page.$eval('.mf-dialog', element => element.scrollWidth <= element.clientWidth + 1), true, 'mobile has no horizontal overflow');
    await page.setViewport({width:1440,height:1000});
    // Bad date order and empty valid data are distinct, with a usable recovery path.
    await click('advanced'); await page.select('#mf-period-kind', 'range'); await idle();
    await page.evaluate(() => { const el=document.querySelector('#mf-input-start'); el.value='2025-01-01'; el.dispatchEvent(new Event('change',{bubbles:true})); }); await idle();
    assert.match(await page.$eval('#mf-status', el=>el.textContent), /開始日/);
    assert.match(await page.$eval('#mf-no-data', el => el.textContent), /開始日/);
    await click('advanced');
    assert.equal(await page.$eval('#mf-advanced', el => el.hidden), true, 'invalid range does not freeze controls');
    await click('advanced');
    await page.evaluate(() => { const el=document.querySelector('#mf-input-start'); el.value='2024-01-01'; el.dispatchEvent(new Event('change',{bubbles:true})); }); await idle();
    assert.deepEqual((await graph()).labels, ['2024-01-03']);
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
    console.log('PASS: year-to-date ranges, balances and missing dates; visible day selection/default, exact-day extraction including leap day, point amount labels and exact yen tooltips, periods preserved, reusable charts, zoom/CSV, themes/mobile, range, prediction removal, cancel/close; 4 MA periods; month-end versus daily calculations; prior-year history; daily refresh; CSV scope; latest month selection; difference mode. Browser uses synthetic data and storage adapter.');
  } catch (error) {
    if (browser) { const pages = await browser.pages(); const page = pages.at(-1); console.error('Browser failure details:', await page.evaluate(() => document.querySelector('#mf-status')?.textContent), errors); }
    throw error;
  } finally {
    if (browser) await browser.close();
    await fs.rm(temporary, {recursive: true, force: true});
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
