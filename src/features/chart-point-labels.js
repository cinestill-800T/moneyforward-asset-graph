const whole = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 });

/** Compact labels on the plot; tooltips retain the exact yen amounts. */
export function formatPointAmount(value, difference = false) {
    const magnitude = Math.abs(value);
    const text = magnitude >= 100000000 ? `${(value / 100000000).toFixed(1)}億`
        : magnitude >= 10000 ? `${whole.format(value / 10000)}万` : value.toLocaleString('ja-JP');
    return difference && value > 0 ? `+${text}` : text;
}

// Use the same evenly spaced observations for dates and amounts. Keep both ends after zoom.
export function labelIndices(first, last, width) {
    const available = width < 550 ? width - 16 : width - 92;
    const count = Math.min(last - first + 1, Math.max(2, Math.floor(available / (width < 840 ? 61 : 68))));
    return Array.from({ length: count }, (_, i) => first + Math.round(i * (last - first) / Math.max(1, count - 1)));
}

// Measure the line on either side of the point, including the width of the text at each edge.
function lineLabelY(points, index, x, halfWidth, area, below, gap) {
    const point = points[index];
    let high = point.y, low = point.y;
    for (const direction of [-1, 1]) {
        const edge = x + direction * (halfWidth + 2);
        for (let i = index + direction; points[i] && !points[i].skip; i += direction) {
            const from = points[i - direction], to = points[i];
            if (to.x < area.left || to.x > area.right || to.x === from.x) break;
            const fraction = Math.min(1, (edge - from.x) / (to.x - from.x));
            const y = from.y + (to.y - from.y) * fraction;
            high = Math.min(high, y);
            low = Math.max(low, y);
            if (fraction < 1) break;
        }
    }
    const upper = Math.min(point.y - gap, high - 14);
    const lower = Math.max(point.y + gap, low + 14);
    return (below || lower - point.y < point.y - upper - 3 || upper < 10) && lower < area.bottom + 5 ? lower : upper;
}

function marker(ctx, x, y, radius, fill, border, width = 0) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (width) {
        ctx.strokeStyle = border;
        ctx.lineWidth = width;
        ctx.stroke();
    }
}

export const pointLabels = {
    id: 'pointLabels',
    beforeDatasetsDraw(chart, _args, { color }) {
        const active = chart.getActiveElements()[0];
        if (!active) return;
        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.setLineDash([3, 4]);
        ctx.moveTo(active.element.x, chartArea.top);
        ctx.lineTo(active.element.x, chartArea.bottom);
        ctx.stroke();
        ctx.restore();
    },
    afterDatasetsDraw(chart, _args, { color, halo, family, ink, stackTotals }) {
        const { ctx, chartArea, width, scales: { x: { min, max } } } = chart;
        if (!chart.data.labels.length || !chartArea.width) return;
        const small = width < 550;
        const size = small ? 11.5 : width < 840 ? 12 : 14;
        const sampled = labelIndices(min, max, width);
        const used = [];
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        function drawAmount(text, x, y, half, fill, strokeWidth) {
            y = Math.max(10, Math.min(chartArea.bottom + 7, y));
            if (used.some(box => Math.abs(box.x - x) < box.half + half && Math.abs(box.y - y) < size + 3)) return;
            used.push({ x, y, half });
            ctx.lineWidth = strokeWidth;
            ctx.strokeStyle = halo;
            ctx.fillStyle = fill;
            ctx.strokeText(text, x, y);
            ctx.fillText(text, x, y);
        }
        if (stackTotals) {
            // Use the CSV total, not a sum of rounded category values.
            ctx.font = `550 ${size}px ${family}`;
            for (const index of sampled) {
                const y = chart.scales.y.getPixelForValue(stackTotals[index]);
                if (!Number.isFinite(y) || y < chartArea.top || y > chartArea.bottom) continue;
                const text = formatPointAmount(stackTotals[index]);
                const half = ctx.measureText(text).width / 2 + 2;
                const x = Math.max(half, Math.min(chartArea.right + 16 - half, chart.scales.x.getPixelForValue(index)));
                drawAmount(text, x, y - 17, half, color, small ? 3 : 4);
            }
        }
        chart.data.datasets.forEach((dataset, datasetIndex) => {
            const type = dataset.seriesType;
            if (!chart.isDatasetVisible(datasetIndex) || type === 'average') return;
            const { data: points, yScale } = chart.getDatasetMeta(datasetIndex);
            const visible = i => points[i] && !points[i].skip && Number.isFinite(dataset.data[i]);
            const category = type === 'category', difference = type === 'difference';
            const actual = type === 'actual', previous = type === 'previous';
            let last = max;
            while (last >= min && !visible(last)) last--;
            if (last < min) return;

            if (actual) {
                const accent = dataset.borderColor;
                const compact = last - min > Math.max(20, chartArea.width / 18);
                const indices = compact ? sampled : Array.from({ length: last - min }, (_, i) => min + i);
                for (const i of indices) {
                    if (i === last || !visible(i)) continue;
                    marker(ctx, points[i].x, points[i].y, small ? 2.8 : 4, halo, accent, small ? 2 : 2.5);
                }
                const active = chart.getActiveElements()[0];
                if (active && active.index !== last && visible(active.index)) {
                    const point = points[active.index];
                    marker(ctx, point.x, point.y, 6, accent, halo, 2);
                }
                const { x, y } = points[last];
                ctx.globalAlpha = 0.15;
                marker(ctx, x, y, small ? 10 : 13, accent);
                ctx.globalAlpha = 1;
                marker(ctx, x, y, small ? 5.5 : 7, accent, halo, 2.5);
            }

            // Draw the latest available value first, even if the last calendar date is missing.
            for (const index of [last, ...sampled.filter(i => i < last)]) {
                if (!visible(index)) continue;
                const value = dataset.data[index], point = points[index];
                const latest = actual && index === last;
                const text = formatPointAmount(value, difference);
                ctx.font = `${latest ? 650 : 550} ${category ? Math.min(size, 12) : size}px ${family}`;
                const half = ctx.measureText(text).width / 2 + 2;
                const left = category ? chartArea.left + 3 : 0;
                const right = category ? chartArea.right - 3 : Math.min(width, chartArea.right + 16);
                const x = Math.max(left + half, Math.min(right - half, point.x));
                let y;
                if (category) {
                    // The stack boundary is cumulative. Center each amount in its own band.
                    y = yScale.getPixelForValue(yScale.getValueForPixel(point.y) - value / 2);
                } else if (difference) {
                    y = point.y + (value < 0 ? 15 : -15);
                } else {
                    const valley = index < last && (index === min || points[index - 1].y < point.y) && points[index + 1].y < point.y;
                    const below = previous ? point.y > chart.getDatasetMeta(0).data[index].y : valley && chart.data.datasets.length === 1;
                    y = lineLabelY(points, index, x, half, chartArea, below, latest ? 25 : small ? 16 : 21);
                }
                drawAmount(text, x, y, half, latest || previous ? dataset.borderColor : category ? ink : color, category ? 1 : small ? 3 : 4);
            }
        });
        ctx.restore();
    }
};
