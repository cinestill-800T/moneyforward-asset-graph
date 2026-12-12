import { assetRepository } from '../api/client.js';
import { EXTENSION_VERSION, settingsStore, applySettings } from '../core/config.js';
import { selectRecords, mergeRecords, movingAverage, previousYearPoints, exportCSV } from '../domain/assets.js';
import { today } from '../domain/dates.js';
import { createGraphState, reduceGraphState, resolveRange } from './graph-state.js';
import { createGraphView } from '../ui/graph-view.js';
import { createGraphImage } from '../ui/graph-image.js';
import { showSettingsModal } from '../ui/modal.js';
import { createChartRenderer } from './chart-renderer.js';
import { createChartZoom } from './chart-zoom.js';

let disposeCurrent;
export function showGraphModal() {
    disposeCurrent?.();
    let state = createGraphState(), request, generation = 0, closed = false;
    let data = { headers: [], records: [], failures: [] };
    let model = { records: [], averages: [], range: resolveRange(state) };
    let status = { loading: false, message: '' };
    const view = createGraphView({ state, version: EXTENSION_VERSION, onAction });
    const renderer = createChartRenderer(view.canvas);
    const zoom = createChartZoom(view.canvas, view.selection, renderer.getChart, view.zoom);
    applySettings(view.root, settingsStore.get());
    const unsubscribe = settingsStore.subscribe(settings => { applySettings(view.root, settings); draw(); });
    function derive(range = model.range) {
        // Reuse the requested dates on redraw, even if midnight passed during a fetch.
        if (!range) return;
        const yearToDate = state.granularity === 'monthly' && state.period.kind === 'relative' && state.period.years === 'ytd';
        let records = selectRecords(data.records, range, state.granularity, state.extraction);
        if (yearToDate && state.extraction !== 'all') {
            const opening = data.records.find(record => record.date === range.start);
            const latest = data.records.findLast(record => record.date >= range.start && record.date <= range.end);
            records = mergeRecords(records, [opening, latest].filter(Boolean));
        }
        const previous = state.compareYear ? previousYearPoints(data.records, records, state.granularity, state.extraction) : null;
        model = { range, records, yearToDate, previous, averages: state.maDays ? movingAverage(data.records, records, state.maDays, data.failures.map(failure => failure.month)) : [] };
    }
    function draw() {
        if (closed) return;
        const message = status.loading || status.error ? status.message
            : (model.records.length ? `${model.records.length}件の実績を表示` : 'この条件に一致するデータがありません')
                + (model.previous?.length && !model.previous.some(Boolean) ? ' 比較できる前年の記録がありません。' : '')
                + (data.cacheWarning ? ' キャッシュを保存できませんでした。表示は継続できます。' : '');
        view.render(state, model, { ...status, message });
        view.legend(renderer.render(state, model, settingsStore.get()));
    }
    function close() {
        if (closed) return;
        closed = true; generation++; request?.abort(); unsubscribe(); zoom.destroy(); renderer.destroy(); view.destroy();
        disposeCurrent = null;
    }
    disposeCurrent = close;
    async function load(force = false) {
        request?.abort();
        const id = ++generation;
        request = new AbortController();
        zoom.reset();
        data = { headers: [], records: [], failures: [] };
        try { derive(resolveRange(state)); }
        catch (error) {
            model = { records: [], averages: [], range: null };
            status = { error: true, message: error.message }; draw(); return;
        }
        status = { loading: true, message: 'データを取得中…' }; draw();
        try {
            const result = await assetRepository.loadRange({ ...model.range, lookbackDays: state.maDays, compareYear: state.compareYear, force, signal: request.signal,
                onProgress({ completed, total }) { if (!closed && id === generation) view.notice(`データを取得中… ${completed} / ${total}ヶ月`); } });
            if (closed || id !== generation) return;
            data = result; derive();
            const failures = result.failures;
            const failed = failures.length > 0;
            const message = failed ? `一部のデータを取得できませんでした（${[...new Set(failures.map(item => item.month))].join('、')}）。${failures[0].message}。更新で再試行できます。${state.maDays ? '該当期間の移動平均は非表示です。' : ''}`
                : model.records.length ? `${model.records.length}件の実績を表示` : 'この条件に一致するデータがありません';
            status = { loading: false, message: message + (result.cacheWarning ? ' キャッシュを保存できませんでした。表示は継続できます。' : ''), error: failed, fetchedAt: result.fetchedAt };
            draw();
        } catch (error) {
            if (closed || id !== generation || error.name === 'AbortError') return;
            status = { loading: false, error: true, message: `取得できませんでした。${error.message}` }; draw();
        }
    }
    async function exportData(type) {
        if (status.loading || !model.records.length) { view.notice('データの取得後にエクスポートできます'); return; }
        try {
            if (type !== 'csv') view.notice('コピー中…');
            const csv = type === 'copyImage' ? null : exportCSV(data.headers, model.records);
            if (type === 'csv') {
                const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
                const link = document.createElement('a'); link.href = url; link.download = `moneyforward_graph_data_${today()}.csv`; link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                view.notice('CSVを保存しました');
            } else if (type === 'copyData') {
                await navigator.clipboard.writeText(csv);
                if (!closed) view.notice('CSVをコピーしました');
            } else {
                const canvas = createGraphImage(view.canvas, view.overview);
                const blob = new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('画像を作成できませんでした')), 'image/png'));
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                if (!closed) view.notice('グラフ画像をコピーしました');
            }
        } catch { if (!closed) view.notice('エクスポートできませんでした。ブラウザのダウンロード・クリップボード権限を確認してください。', true); }
    }
    function onAction(action) {
        if (action.type === 'close') return close();
        if (action.type === 'escape') return zoom.isActive() ? zoom.reset() : close();
        if (action.type === 'resetZoom') return zoom.reset();
        if (action.type === 'settings') return showSettingsModal();
        if (action.type === 'toggleTheme') return void toggleTheme();
        if (['csv', 'copyData', 'copyImage'].includes(action.type)) return void exportData(action.type);
        if (action.type === 'refresh') return void load(true);
        const previous = state;
        state = reduceGraphState(state, action);
        const needsLoad = ['period', 'periodKind', 'year', 'start', 'end', 'granularity', 'month'].includes(action.type) || state.maDays > previous.maDays;
        if (needsLoad || state.compareYear !== previous.compareYear) return void load();
        if (['mode', 'extraction'].includes(action.type)) zoom.reset();
        try { derive(); draw(); } catch (error) { view.notice(error.message, true); }
    }
    async function toggleTheme() {
        try { await settingsStore.save({ dark: !settingsStore.get().dark }); }
        catch { if (!closed) view.notice('表示モードを保存できませんでした。もう一度お試しください。', true); }
    }
    void load();
}
