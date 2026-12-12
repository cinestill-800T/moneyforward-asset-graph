import { changeBetween, maLabel } from '../domain/assets.js';
import { currency } from '../ui/shared.js';
import { pointLabels } from './chart-point-labels.js';

export function createChartRenderer(canvas) {
    let chart;
    function render(state, model, { theme, dark }) {
        const { records, averages } = model;
        const colors = [theme.color1, theme.color2, theme.color3, '#b49be8', '#db95aa', '#8dcbd1', '#acb49e'];
        const labels = records.map(record => record.date);
        const text = dark ? '#abb6c7' : '#50617a';
        const grid = dark ? '#ffffff0d' : '#18335314';
        const datasets = [];
        if (state.mode === 'difference') {
            datasets.push({ label: '前回からの増減', seriesType: 'difference', data: records.map((record, i) => changeBetween(records[i - 1]?.total, record.total).difference),
                backgroundColor: records.map((record, i) => record.total < records[i - 1]?.total ? '#d58596' : theme.color2), borderRadius: 3 });
        } else if (state.mode === 'stacked') {
            const categories = [...new Set(records.flatMap(record => Object.keys(record.categories)))];
            categories.forEach((name, i) => datasets.push({ label: name, seriesType: 'category', data: records.map(record => record.categories[name] ?? null),
                borderColor: colors[i % colors.length], backgroundColor: colors[i % colors.length], borderWidth: 1, fill: i ? '-1' : 'origin', stack: 'assets', pointRadius: records.length <= 50 ? 3 : 0 }));
        } else {
            datasets.push({ label: '資産総額', seriesType: 'actual', data: records.map(record => record.total), borderColor: theme.color1,
                backgroundColor: context => {
                    const area = context.chart.chartArea;
                    if (!area) return 'transparent';
                    const gradient = context.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
                    // Alpha conversion works for both hex and HSL theme presets.
                    const color = globalThis.Chart.helpers.color(theme.color1);
                    gradient.addColorStop(0, color.alpha(dark ? 0.18 : 0.12).rgbString());
                    gradient.addColorStop(1, color.alpha(0).rgbString());
                    return gradient;
                }, fill: true, pointRadius: records.length <= 50 ? 3 : 0, pointHoverRadius: 5, borderWidth: 2.3 });
            if (model.previous?.some(Boolean)) {
                datasets.push({ label: '前年の資産総額', seriesType: 'previous', data: model.previous.map(point => point?.total ?? null),
                    borderColor: theme.color2, borderDash: [5, 4], borderWidth: 2, pointRadius: records.length <= 50 ? 3 : 0, fill: false });
            }
        }
        if (state.maDays && state.mode !== 'difference') datasets.push({ label: `${maLabel(state.maDays)}移動平均`, seriesType: 'average', data: averages,
            borderColor: theme.color3, borderDash: [6, 5], borderWidth: 1.8, pointRadius: 0, fill: false, stack: 'average' });
        const type = state.mode === 'difference' ? 'bar' : 'line';
        const showDay = state.granularity === 'daily' || model.yearToDate;
        const options = {
            responsive: true, maintainAspectRatio: false, animation: false, normalized: true,
            interaction: { intersect: false, mode: 'index' },
            layout: { padding: { top: 20, right: 12, bottom: 4 } },
            elements: { line: { tension: 0.12, spanGaps: false } },
            plugins: { pointLabels: { color: text, halo: dark ? '#171c24' : '#ffffff' }, legend: { display: false }, tooltip: {
                backgroundColor: dark ? '#232c39' : '#ffffff', titleColor: dark ? '#f0f4fb' : '#18273c', bodyColor: text,
                borderColor: grid, borderWidth: 1, padding: 13, displayColors: true,
                callbacks: { label: item => {
                    const label = item.dataset.seriesType === 'previous' ? `前年（${model.previous[item.dataIndex].date}）` : item.dataset.label;
                    return `${label}: ${currency(item.parsed.y)}`;
                } }
            } },
            scales: {
                x: { grid: { display: state.grid, color: grid }, border: { display: false }, ticks: { color: text, maxRotation: 0, autoSkip: true, maxTicksLimit: 9, padding: 14,
                    callback(value) { const date = this.getLabelForValue(value); return showDay ? date.slice(5).replace('-', '/') : date.slice(0, 7).replace('-', '/'); } } },
                y: { stacked: state.mode === 'stacked', beginAtZero: state.mode !== 'total', grid: { color: grid, drawTicks: false }, border: { display: false },
                    ticks: { color: text, maxTicksLimit: 6, padding: 12, callback: value => `${new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 }).format(value / 10000)}万` } }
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
        return datasets.map(dataset => ({ label: dataset.label, color: dataset.borderColor || theme.color2, dashed: !!dataset.borderDash }));
    }
    return { render, getChart: () => chart, destroy() { chart?.destroy(); chart = null; } };
}
