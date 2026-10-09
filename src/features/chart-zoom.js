/** Zoom changes the Chart.js viewport, never the selected observations. */
export function createChartZoom(canvas, selection, getChart, onChange) {
    const listeners = new AbortController();
    let start = null, active = false;
    const xPosition = event => {
        const chart = getChart();
        return Math.max(chart.chartArea.left, Math.min(chart.chartArea.right, event.clientX - canvas.getBoundingClientRect().left));
    };
    function cancel() { start = null; selection.hidden = true; }
    canvas.addEventListener('pointerdown', event => {
        const chart = getChart();
        if (event.button !== 0 || !chart || chart.data.labels.length < 3) return;
        const y = event.clientY - canvas.getBoundingClientRect().top;
        if (y < chart.chartArea.top || y > chart.chartArea.bottom) return;
        start = xPosition(event);
        canvas.setPointerCapture(event.pointerId);
    }, { signal: listeners.signal });
    canvas.addEventListener('pointermove', event => {
        if (start === null) return;
        const chart = getChart(), end = xPosition(event);
        selection.hidden = false;
        Object.assign(selection.style, { left: `${Math.min(start, end)}px`, width: `${Math.abs(end - start)}px`, top: `${chart.chartArea.top}px`, height: `${chart.chartArea.bottom - chart.chartArea.top}px` });
    }, { signal: listeners.signal });
    canvas.addEventListener('pointerup', event => {
        if (start === null) return;
        const chart = getChart(), end = xPosition(event);
        if (Math.abs(end - start) >= 12) {
            const a = chart.scales.x.getValueForPixel(Math.min(start, end));
            const b = chart.scales.x.getValueForPixel(Math.max(start, end));
            if (b > a) {
                chart.options.scales.x.min = a; chart.options.scales.x.max = b;
                chart.update('none'); active = true; onChange(true);
            }
        }
        cancel();
    }, { signal: listeners.signal });
    canvas.addEventListener('pointercancel', cancel, { signal: listeners.signal });
    canvas.addEventListener('lostpointercapture', cancel, { signal: listeners.signal });
    function reset() {
        cancel();
        const chart = getChart();
        if (chart) { delete chart.options.scales.x.min; delete chart.options.scales.x.max; chart.update('none'); }
        active = false; onChange(false);
    }
    return { reset, isActive: () => active, destroy() { listeners.abort(); cancel(); } };
}
