import { PERIODS, canCompareYear } from '../features/graph-state.js';
import { MA_PERIODS, changeBetween, summarize } from '../domain/assets.js';
import { formatDisplayDate, today } from '../domain/dates.js';
import { escapeHTML as e, icon, currency, signedCurrency, percent, trapFocus } from './shared.js';

const buttons = (type, options) => options.map(([value, label, symbol]) => `<button type="button" data-action="${type}" data-value="${value}" aria-pressed="false">${symbol ? icon(symbol) : ''}${label}</button>`).join('');

export function createGraphView({ state: initial, version, onAction }) {
    const previousFocus = document.activeElement;
    const root = document.createElement('div');
    root.className = 'mf-app mf-overlay';
    root.innerHTML = `<section class="mf-dialog" role="dialog" aria-modal="true" aria-labelledby="mf-graph-title">
      <header class="mf-header">
        <div class="mf-brand" title="Asset Graph v${e(version)}">
          <svg aria-hidden="true" class="mf-logo" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#171c24"/><path d="m28 86 23-27 19 14 29-34" fill="none" stroke="#76a6ff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><circle cx="99" cy="39" r="6" fill="#e6edf6"/></svg>
          <strong id="mf-graph-title">Asset Graph<span class="mf-sr"> 資産推移</span></strong>
        </div>
        <div class="mf-segments mf-modes" role="group" aria-label="グラフ形式">${buttons('mode', [['total', '合計', 'chart'], ['stacked', '内訳', 'layers'], ['difference', '増減', 'bars']])}</div>
        <div class="mf-header-actions">
          <button type="button" id="mf-modal-fetch" data-action="refresh" aria-label="データを更新" title="データを更新">${icon('refresh')}</button>
          <details class="mf-export"><summary aria-label="エクスポート" title="エクスポート">${icon('download')}</summary>
            <div class="mf-export-menu"><button type="button" data-action="csv">CSV保存</button><button type="button" data-action="copyData">CSVコピー</button><button type="button" data-action="copyImage">画像コピー</button></div>
          </details>
          <button type="button" data-action="toggleTheme" id="mf-theme-toggle">${icon('sun')}${icon('moon')}</button>
          <button type="button" class="mf-icon-button" id="mf-modal-close" data-action="close" aria-label="グラフを閉じる" title="閉じる">${icon('close')}</button>
        </div>
      </header>
      <div class="mf-content">
        <section class="mf-overview" aria-label="資産サマリー">
          <div class="mf-balance">
            <div class="mf-total"><span class="mf-eyebrow">資産総額</span><strong id="mf-total-value">—</strong></div>
            <div class="mf-change">
              <div>${icon('trend')}<strong id="mf-change-value">—</strong><span id="mf-change-percent">—</span><span class="mf-eyebrow">期間中の増減</span></div>
              <span id="mf-change-note" class="mf-hint" hidden></span>
            </div>
          </div>
          <div class="mf-period-info">
            <button type="button" id="mf-dates" data-action="dates" aria-controls="mf-advanced" aria-expanded="false" title="表示期間を指定">
              ${icon('calendar')}<span id="mf-period-label" class="mf-sr">10年</span><span id="mf-period-dates">—</span>${icon('chevron')}
            </button>
            <div class="mf-periods" role="group" aria-label="表示期間">${buttons('period', PERIODS.map(period => [period.value, period.label]))}</div>
          </div>
        </section>
        <div class="mf-chart-toolbar">
          <div id="mf-chart-legend" class="mf-chart-legend"></div>
          <div class="mf-inline"><span id="mf-zoom-state" class="mf-hint">ドラッグで拡大</span><button type="button" id="mf-zoom-reset" data-action="resetZoom" hidden>ズーム解除</button></div>
        </div>
        <div class="mf-chart-stage">
          <canvas id="mf-chart" tabindex="0" role="img" aria-label="資産推移グラフ" aria-describedby="mf-chart-hint"></canvas>
          <div id="mf-zoom-selection" class="mf-zoom-selection" hidden></div>
          <div id="mf-no-data" class="mf-empty">表示条件を選んでデータを読み込みます</div>
          <div id="mf-loading" class="mf-loading" hidden>データを取得中…</div>
        </div>
        <span id="mf-chart-reading" class="mf-sr" aria-live="polite"></span>
        <span id="mf-chart-hint" class="mf-sr">左右の矢印キーで日付と金額を確認できます。ドラッグすると拡大します。</span>
        <section class="mf-controls" aria-label="グラフの表示条件">
          <div class="mf-tools">
            <div class="mf-segments mf-unit" role="group" aria-label="表示単位">${buttons('granularity', [['monthly', '月次'], ['daily', '日次']])}</div>
            <label class="mf-option" for="mf-select-day">抽出日
              <span><select id="mf-select-day" data-field="extraction" aria-describedby="mf-extraction-hint"><option value="all">全日</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">毎月${i + 1}日</option>`).join('')}<option value="last">月末</option></select>${icon('chevron')}</span>
            </label>
            <label class="mf-option" for="mf-ma-days">移動平均
              <span><select id="mf-ma-days" data-field="ma" title="1ヶ月は30日、3ヶ月は90日です">${MA_PERIODS.map(({ days, label }) => `<option value="${days}">${label}</option>`).join('')}</select>${icon('chevron')}</span>
            </label>
            <label class="mf-compare" title="合計の「1年」「指定年」「日次」で選べます"><input type="checkbox" role="switch" id="mf-chart-year-compare-check" data-field="compareYear">前年と比較</label>
            <button type="button" data-action="advanced" id="mf-details-toggle" aria-controls="mf-advanced" aria-expanded="false" aria-label="詳細設定" title="詳細設定">${icon('settings')}<span>詳細設定</span></button>
          </div>
          <span id="mf-extraction-hint" class="mf-hint"></span>
          <div id="mf-daily-nav" class="mf-daily-nav" hidden>
            <label>日次の対象年 <select id="mf-daily-year" aria-label="日次の対象年">${Array.from({ length: new Date().getFullYear() - 1999 }, (_, i) => new Date().getFullYear() - i).map(year => `<option>${year}</option>`).join('')}</select></label>
            <div class="mf-segments mf-months" aria-label="日次の対象月">${buttons('monthNumber', Array.from({ length: 12 }, (_, i) => [i + 1, `${i + 1}月`]))}</div>
          </div>
          <div id="mf-advanced" class="mf-advanced" hidden>
            <div class="mf-advanced-period">
              <label>表示期間 <select data-field="periodKind" id="mf-period-kind"><option value="relative">クイック期間</option><option value="year">指定年</option><option value="range">期間指定</option></select></label>
              <label id="mf-year-field" hidden>年 <select data-field="year" id="mf-select-year">${Array.from({ length: new Date().getFullYear() - 1999 }, (_, i) => new Date().getFullYear() - i).map(year => `<option>${year}</option>`).join('')}</select></label>
              <div id="mf-range-fields" class="mf-inline" hidden><label>開始日 <input type="date" id="mf-input-start" data-field="start" max="${today()}"></label><label>終了日 <input type="date" id="mf-input-end" data-field="end" max="${today()}"></label></div>
            </div>
            <div class="mf-inline">
              <label><input type="checkbox" id="mf-grid" data-field="grid"> 縦グリッド</label>
              <button type="button" data-action="settings">${icon('settings')}テーマと設定</button>
              <span class="mf-hint">移動平均は日次の記録から計算します。1ヶ月は30日、3ヶ月は90日です。</span>
            </div>
          </div>
        </section>
        <section class="mf-summary-section">
          <div class="mf-summary-heading">
            <button type="button" data-action="summary" id="mf-summary-toggle" aria-expanded="false" aria-controls="mf-summary">${icon('table')}月次・年次サマリー${icon('chevron')}</button>
            <div class="mf-status-line"><span id="mf-status" role="status" aria-live="polite"></span><span id="mf-updated"></span></div>
          </div>
          <div id="mf-summary" hidden><div class="mf-segments" role="group" aria-label="サマリーの集計単位">${buttons('summaryMode', [['monthly', '月次'], ['yearly', '年次']])}</div><div id="mf-summary-table"></div></div>
        </section>
      </div>
    </section>`;
    document.body.appendChild(root);
    const listener = new AbortController();
    const $ = selector => root.querySelector(selector);
    let state = initial;
    root.addEventListener('click', event => {
        if (!event.target.closest('.mf-export')) $('.mf-export').open = false;
        const button = event.target.closest('button[data-action]');
        if (!button || button.disabled) return;
        let type = button.dataset.action, value = button.dataset.value;
        if (type === 'monthNumber') { type = 'month'; value = `${state.month.slice(0, 4)}-${String(value).padStart(2, '0')}`; }
        if (button.closest('.mf-export-menu')) {
            $('.mf-export').open = false;
            $('.mf-export summary').focus({ preventScroll: true });
        }
        if (type === 'dates') {
            if (!state.advanced) onAction({ type: 'advanced' });
            const target = state.granularity === 'daily' ? $('#mf-daily-year') : $('#mf-period-kind');
            target.focus();
            target.scrollIntoView({block: 'nearest'});
            return;
        }
        onAction({ type, value });
        if (type === 'advanced' && state.advanced) $('#mf-advanced').scrollIntoView({ block: 'nearest' });
        if (type === 'summary' && state.summary) $('#mf-summary').scrollIntoView({ block: 'nearest' });
        if (type === 'granularity' && state.granularity === 'daily') $('#mf-daily-nav').scrollIntoView({ block: 'nearest' });
    }, { signal: listener.signal });
    root.addEventListener('change', event => {
        const input = event.target;
        if (input.id === 'mf-daily-year') {
            const current = today().slice(0, 7);
            const month = `${input.value}-${state.month.slice(5)}`;
            onAction({ type: 'month', value: month > current ? current : month });
        } else if (input.dataset.field) onAction({ type: input.dataset.field, value: input.type === 'checkbox' ? input.checked : input.value });
    }, { signal: listener.signal });
    root.addEventListener('keydown', event => {
        trapFocus(root, event);
        if (event.key === 'Escape') {
            event.preventDefault();
            if ($('.mf-export').open) {
                $('.mf-export').open = false;
                $('.mf-export summary').focus();
            }
            else onAction({ type: 'escape' });
        }
    }, { signal: listener.signal });
    $('#mf-modal-close').focus();

    function render(next, model, { loading = false, message = '', error = false, fetchedAt = null } = {}) {
        state = next;
        root.querySelectorAll('[data-action][data-value]').forEach(button => {
            const type = button.dataset.action;
            const selected = type === 'period' ? state.granularity === 'monthly' && state.period.kind === 'relative' && state.period.years === button.dataset.value
                : type === 'monthNumber' ? Number(state.month.slice(5)) === Number(button.dataset.value)
                : state[type] === button.dataset.value;
            button.setAttribute('aria-pressed', String(selected));
            button.classList.toggle('is-selected', selected);
            if (type === 'monthNumber') button.disabled = `${state.month.slice(0, 4)}-${button.dataset.value.padStart(2, '0')}` > today().slice(0, 7);
        });
        const themeLabel = root.dataset.theme === 'dark' ? 'ライトモードに切り替える' : 'ダークモードに切り替える';
        $('#mf-theme-toggle').setAttribute('aria-label', themeLabel);
        $('#mf-theme-toggle').title = themeLabel;
        $('#mf-ma-days').value = String(state.maDays);
        $('#mf-daily-nav').hidden = state.granularity !== 'daily';
        $('#mf-daily-year').value = state.month.slice(0, 4);
        $('#mf-advanced').hidden = !state.advanced;
        $('#mf-details-toggle').setAttribute('aria-expanded', String(state.advanced));
        $('#mf-dates').setAttribute('aria-expanded', String(state.advanced));
        $('#mf-period-kind').value = state.period.kind;
        $('#mf-period-kind').disabled = state.granularity === 'daily';
        $('#mf-year-field').hidden = state.period.kind !== 'year' || state.granularity === 'daily';
        $('#mf-range-fields').hidden = state.period.kind !== 'range' || state.granularity === 'daily';
        $('#mf-select-year').value = String(state.period.year);
        $('#mf-input-start').value = state.period.start;
        $('#mf-input-end').value = state.period.end;
        $('#mf-select-day').value = state.extraction;
        $('#mf-select-day').disabled = state.granularity === 'daily';
        $('#mf-extraction-hint').classList.toggle('mf-sr', !model.yearToDate && state.granularity !== 'daily');
        const extractionHint = state.granularity === 'daily' ? '日次では対象月の全日を表示します'
            : state.extraction === 'all' ? '指定期間の全日を表示します'
                : state.extraction === 'last' ? '毎月の最終データを比較します' : `毎月${state.extraction}日の資産額を比較します`;
        $('#mf-extraction-hint').textContent = model.yearToDate && state.extraction !== 'all'
            ? `${extractionHint}。1月1日と最新の記録も表示します` : extractionHint;
        $('#mf-grid').checked = state.grid;
        $('#mf-chart-year-compare-check').checked = state.compareYear;
        $('#mf-chart-year-compare-check').disabled = !canCompareYear(state);
        $('#mf-loading').hidden = !loading;
        $('#mf-modal-fetch').disabled = loading;
        $('#mf-chart').setAttribute('aria-busy', String(loading));
        const records = model.records;
        const first = records[0], latest = records.at(-1);
        const canCompare = model.yearToDate ? first?.date === model.range.start : records.length > 1;
        const { difference, percent: deltaPercent } = changeBetween(canCompare ? first.total : null, latest?.total);
        $('#mf-total-value').textContent = currency(latest?.total);
        $('#mf-change-value').textContent = signedCurrency(difference);
        $('#mf-change-percent').textContent = percent(deltaPercent);
        $('.mf-change').classList.toggle('is-negative', difference < 0);
        $('.mf-change').classList.toggle('is-flat', !difference);
        const changeNote = $('#mf-change-note');
        changeNote.textContent = '';
        if (!loading && latest) {
            const lastDate = formatDisplayDate(latest.date);
            if (model.yearToDate) {
                if (latest.date !== model.range.end) {
                    changeNote.textContent = `${canCompare ? '' : '1月1日の記録なし・'}最新の記録日 ${lastDate}`;
                } else if (!canCompare) changeNote.textContent = '1月1日の記録がないため、増減を表示できません';
            } else if (!canCompare) {
                changeNote.textContent = `記録日 ${lastDate}`;
            } else if (first.date !== model.range.start || latest.date !== model.range.end) {
                changeNote.textContent = `比較日 ${formatDisplayDate(first.date)} — ${lastDate}`;
            }
        }
        changeNote.hidden = !changeNote.textContent;
        $('#mf-period-label').textContent = state.granularity === 'daily' ? `${state.month.replace('-', '年')}月 日次`
            : state.period.kind === 'relative' ? PERIODS.find(period => period.value === state.period.years)?.label
                : state.period.kind === 'year' ? `${state.period.year}年` : '指定期間';
        $('#mf-period-dates').textContent = model.range ? `${formatDisplayDate(model.range.start)} — ${formatDisplayDate(model.range.end)}` : '—';
        $('#mf-no-data').hidden = records.length > 0 || loading;
        $('#mf-no-data').textContent = !model.range ? message
            : error ? 'データを取得できませんでした。更新ボタンで再試行してください。' : 'この条件に一致するデータがありません';
        $('#mf-status').textContent = message;
        $('#mf-status').classList.toggle('is-error', error);
        $('#mf-chart').setAttribute('aria-label', `資産推移グラフ ${records.length}件。表示中の値はサマリーまたはCSVで確認できます。`);
        $('#mf-summary').hidden = !state.summary;
        $('#mf-summary-toggle').setAttribute('aria-expanded', String(state.summary));
        $('#mf-updated').textContent = fetchedAt ? `最終取得 ${new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(fetchedAt))}` : '';
        if (state.summary) {
            const rows = summarize(records, state.summaryMode);
            $('#mf-summary-table').innerHTML = `<table><thead><tr><th scope="col">${state.summaryMode === 'yearly' ? '年' : '月'}</th><th scope="col">資産合計</th><th scope="col">${state.summaryMode === 'yearly' ? '前年' : '前月'}比</th><th scope="col">増減率</th></tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${e(row.label)}</th><td>${currency(row.total)}</td><td class="${row.difference < 0 ? 'mf-negative' : 'mf-positive'}">${signedCurrency(row.difference)}</td><td>${percent(row.percent)}</td></tr>`).join('')}</tbody></table>`;
        }
    }
    return {
        root, overview: $('.mf-overview'), canvas: $('#mf-chart'), selection: $('#mf-zoom-selection'), render,
        legend(items) {
            $('#mf-chart-legend').innerHTML = items.length < 2 ? '' : items.map(item => `<span><i style="--line-color:${e(item.color)}" class="${item.dashed ? 'is-dashed' : ''}"></i>${e(item.label)}</span>`).join('');
        },
        zoom(active) { $('#mf-zoom-reset').hidden = !active; $('#mf-zoom-state').textContent = active ? '拡大中 · CSVとサマリーの対象範囲は変わりません' : 'ドラッグで拡大'; },
        notice(message, error = false) { $('#mf-status').textContent = message; $('#mf-status').classList.toggle('is-error', error); },
        destroy() { listener.abort(); root.remove(); if (previousFocus?.isConnected) previousFocus.focus(); }
    };
}
