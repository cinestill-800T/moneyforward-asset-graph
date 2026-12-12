import { changeBetween, maLabel } from '../domain/assets.js';
import { dayNumber } from '../domain/dates.js';
import { currency } from '../ui/shared.js';
import { labelIndices, pointLabels } from './chart-point-labels.js';

const axisAmount = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
const translucent = (color, alpha) => globalThis.Chart.helpers.color(color).alpha(alpha).rgbString();

function areaFill({ chart }, color, dark) {
    const area = chart.chartArea;
    if (!area) return 'transparent';
    const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
    gradient.addColorStop(0, translucent(color, dark ? 0.34 : 0.22));
    gradient.addColorStop(0.66, translucent(color, dark ? 0.105 : 0.075));
    gradient.addColorStop(1, translucent(color, 0.008));
    return gradient;
}

// Reuse the actual tooltip items so mouse, keyboard and spoken amounts always agree.
function enablePointNavigation(canvas, getChart) {
    const reading = canvas.closest('.mf-dialog')?.querySelector('#mf-chart-reading');
    const controller = new AbortController();
    const options = { signal: controller.signal };
    // Chart.js can clear hover asynchronously after a tap. Keep the keyboard position independent.
    let selected = null;
    function inspect(key) {
        const chart = getChart();
        if (!chart?.data.labels.length) return;
        const { min, max } = chart.scales.x;
        const current = selected ?? chart.tooltip.getActiveElements()[0]?.index;
        const step = key === 'Home' || key === 'ArrowRight' ? 1 : -1;
        const next = current == null ? (step > 0 ? min : max) : Math.max(min, Math.min(max, current + step));
        const first = key === 'Home' ? min : key === 'End' ? max : next;
        for (let index = first; index >= min && index <= max; index += step) {
            const active = chart.data.datasets.flatMap((series, datasetIndex) =>
                Number.isFinite(series.data[index]) && chart.isDatasetVisible(datasetIndex) ? [{ datasetIndex, index }] : []);
            if (!active.length) continue;
            selected = index;
            const { x, y } = chart.getDatasetMeta(active[0].datasetIndex).data[index];
            chart.setActiveElements(active);
            chart.tooltip.setActiveElements(active, { x, y });
            chart.draw();
            if (reading) reading.textContent = [...chart.tooltip.title, ...chart.tooltip.body.flatMap(row => row.lines), ...chart.tooltip.footer].join('、');
            break;
        }
    }
    canvas.addEventListener('focus', () => {
        if (canvas.matches(':focus-visible')) inspect('End');
    }, options);
    canvas.addEventListener('pointerdown', () => { selected = null; }, options);
    canvas.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || !['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        inspect(event.key);
    }, options);
    canvas.addEventListener('blur', () => {
        selected = null;
        if (reading) reading.textContent = '';
        const chart = getChart();
        if (!chart) return;
        chart.setActiveElements([]);
        chart.tooltip.setActiveElements([], { x: 0, y: 0 });
        chart.draw();
    }, options);
    return controller;
}

export function createChartRenderer(canvas) {
    let chart;
    const navigation = enablePointNavigation(canvas, () => chart);
    function render(state, model, { theme, dark }) {
        const { records, averages } = model;
        const style = getComputedStyle(canvas);
        const token = (name, fallback) => style.getPropertyValue('--mf-' + name).trim() || fallback;
        const primary = token('accent-1', theme.color1);
        const secondary = token('accent-2', theme.color2);
        const average = token('accent-3', theme.color3);
        const positive = token('positive', secondary);
        const negative = token('negative', dark ? '#ff827c' : '#c13840');
        // Only the default theme substitutes surface-specific colors. Preserve custom preset order.
        const colors = primary === theme.color1
            ? [primary, secondary, average, '#b49be8', '#db95aa', '#8dcbd1', '#acb49e']
            : [secondary, dark ? '#30d7be' : '#25b8a3', primary, '#db95aa', '#8dcbd1', '#acb49e', average];
        const labels = records.map(record => record.date);
        const ink = token('text', dark ? '#f6f6f8' : '#1d1d1f');
        const paper = token('bg', dark ? '#17181b' : '#ffffff');
        const muted = token('muted', dark ? '#a4a5b0' : '#666972');
        const grid = dark ? '#b5caef2b' : '#19294620';
        const datasets = [];
        if (state.mode === 'difference') {
            datasets.push({ label: '前回からの増減', seriesType: 'difference', data: records.map((record, i) => changeBetween(records[i - 1]?.total, record.total).difference),
                backgroundColor: records.map((record, i) => record.total < records[i - 1]?.total ? negative : positive),
                borderRadius: 6, borderSkipped: false, maxBarThickness: 64, barPercentage: 0.72 });
        } else if (state.mode === 'stacked') {
            const categories = [...new Set(records.flatMap(record => Object.keys(record.categories)))];
            categories.forEach((name, i) => {
                const color = colors[i % colors.length];
                datasets.push({ label: name, seriesType: 'category', data: records.map(record => record.categories[name] ?? null),
                    borderColor: color, backgroundColor: translucent(color, dark ? 0.5 : 0.32), borderWidth: 1.65,
                    fill: i ? '-1' : 'origin', stack: 'assets', pointRadius: records.length === 1 ? 4 : 0 });
            });
        } else {
            datasets.push({ label: '資産総額', seriesType: 'actual', data: records.map(record => record.total), borderColor: primary,
                backgroundColor: context => areaFill(context, primary, dark), fill: true, pointRadius: 0, pointHoverRadius: 6,
                borderWidth: context => context.chart.width < 550 ? 2.6 : 3.4 });
            if (model.previous?.some(Boolean)) {
                datasets.push({ label: '前年の資産総額', seriesType: 'previous', data: model.previous.map(point => point?.total ?? null),
                    borderColor: secondary, borderDash: [6, 6], borderWidth: 2.2, pointRadius: records.length === 1 ? 3 : 0, fill: false });
            }
        }
        if (state.maDays && state.mode !== 'difference') datasets.push({ label: `${maLabel(state.maDays)}移動平均`, seriesType: 'average', data: averages,
            borderColor: average, borderDash: [6, 5], borderWidth: 2, pointRadius: 0, fill: false, stack: 'average' });
        const type = state.mode === 'difference' ? 'bar' : 'line';
        const daily = state.granularity === 'daily';
        const font = context => ({ family: style.fontFamily, size: context.chart.width < 550 ? 11 : 13, weight: 500 });
        const options = {
            responsive: true, maintainAspectRatio: false, animation: false, normalized: true,
            interaction: { intersect: false, mode: 'index' },
            layout: { padding: { top: 36, left: 14, right: 2 } },
            elements: { line: { cubicInterpolationMode: 'monotone', spanGaps: false, borderCapStyle: 'round' } },
            plugins: {
                pointLabels: { color: token('dim', muted), halo: paper, family: style.fontFamily, ink,
                    stackTotals: state.mode === 'stacked' ? records.map(record => record.total) : null },
                legend: { display: false },
                tooltip: {
                    backgroundColor: paper, titleColor: muted, bodyColor: ink, footerColor: ink, cornerRadius: 14,
                    titleFont: { family: style.fontFamily, size: 13, weight: 500 }, bodyFont: { family: style.fontFamily, size: 14, weight: 600 },
                    borderColor: grid, borderWidth: 1, padding: 14, boxWidth: 10, boxHeight: 10, boxPadding: 5, bodySpacing: 6, titleMarginBottom: 8,
                    callbacks: {
                        label(item) {
                            const label = item.dataset.seriesType === 'previous' ? `前年（${model.previous[item.dataIndex].date}）` : item.dataset.label;
                            return `${label}: ${currency(item.parsed.y)}`;
                        },
                        footer: items => state.mode !== 'total' && items.length ? `資産総額: ${currency(records[items[0].dataIndex].total)}` : ''
                    }
                }
            },
            scales: {
                x: {
                    afterBuildTicks(scale) {
                        scale.ticks = labelIndices(scale.min, scale.max, scale.chart.width).map(value => ({ value }));
                    },
                    offset: type === 'bar' || labels.length === 1,
                    grid: { drawOnChartArea: !!state.grid, color: grid, tickLength: 18, tickColor: 'transparent' }, border: { display: false, dash: [3, 4] },
                    ticks: { color: muted, font, maxRotation: 0, autoSkip: false, padding: 4,
                        callback(value) {
                            const date = this.getLabelForValue(value);
                            const month = Number(date.slice(5, 7)), day = Number(date.slice(8));
                            if (daily) return `${day}日`;
                            const span = dayNumber(labels[this.max]) - dayNumber(labels[this.min]);
                            if (span > 366) return date.slice(0, 7).replace('-', '/');
                            if (model.yearToDate || state.extraction === 'all' || span < 120) return `${month}/${day}`;
                            return `${month}月`;
                        } }
                },
                y: { position: 'right', stacked: state.mode === 'stacked', beginAtZero: state.mode !== 'total',
                    grid: { color: grid, drawTicks: false }, border: { display: false, dash: [3, 4] },
                    ticks: { display: context => context.chart.width >= 550, color: muted, font, crossAlign: 'far', maxTicksLimit: 6, padding: 14,
                        callback: value => Math.abs(value) >= 10000 ? `${axisAmount.format(value / 10000)}万` : value.toLocaleString('ja-JP') } }
            }
        };
        if (chart && chart.config.type !== type) { chart.destroy(); chart = null; }
        if (!chart) chart = new globalThis.Chart(canvas, { type, data: { labels, datasets }, plugins: [pointLabels], options });
        else {
            const { min, max } = chart.options.scales.x;
            if (min !== undefined) options.scales.x.min = min;
            if (max !== undefined) options.scales.x.max = max;
            chart.data = { labels, datasets };
            chart.options = options;
            chart.update('none');
        }
        return datasets.map(dataset => ({ label: dataset.label, color: dataset.borderColor || positive, dashed: !!dataset.borderDash }));
    }
    return { render, getChart: () => chart, destroy() { navigation.abort(); chart?.destroy(); chart = null; } };
}
