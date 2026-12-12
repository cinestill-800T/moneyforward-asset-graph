/** Compact labels on the plot; tooltips retain the exact yen amounts. */
export function formatPointAmount(value, difference = false) {
    const magnitude = Math.abs(value);
    const text = magnitude >= 100000000 ? `${(value / 100000000).toFixed(1)}億`
        : magnitude >= 10000 ? `${(value / 10000).toFixed(0)}万` : value.toLocaleString('ja-JP');
    return difference && value > 0 ? `+${text}` : text;
}

export const pointLabels = {
    id: 'pointLabels',
    afterDatasetsDraw(chart, _args, { color, halo }) {
        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.font = '600 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = halo;
        ctx.fillStyle = color;
        chart.data.datasets.forEach((dataset, datasetIndex) => {
            if (!chart.isDatasetVisible(datasetIndex) || dataset.seriesType === 'average') return;
            const visible = chart.getDatasetMeta(datasetIndex).data.flatMap((element, index) => {
                const value = dataset.data[index];
                if (!Number.isFinite(value) || element.skip || element.x < chartArea.left || element.x > chartArea.right) return [];
                return [{ element, value }];
            });
            const difference = dataset.seriesType === 'difference';
            const limit = Math.min(difference ? 12 : 20, Math.max(2, Math.floor(chartArea.width / 65)));
            const stride = Math.max(1, Math.ceil((visible.length - 1) / (limit - 1)));
            visible.forEach(({ element, value }, index) => {
                if (index % stride !== 0 && index !== visible.length - 1) return;
                const text = formatPointAmount(value, difference);
                const halfWidth = ctx.measureText(text).width / 2;
                const x = Math.max(chartArea.left + halfWidth, Math.min(chartArea.right - halfWidth, element.x));
                const offset = dataset.seriesType === 'previous' ? 14 : -14;
                const y = Math.max(chartArea.top - 8, Math.min(chartArea.bottom - 8, element.y + offset));
                ctx.strokeText(text, x, y);
                ctx.fillText(text, x, y);
            });
        });
        ctx.restore();
    }
};
