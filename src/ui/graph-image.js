// Use the displayed summary, including any missing-data note, without recalculating balances.
export function createGraphImage(chart, overview) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const width = chart.getBoundingClientRect().width;
    const scale = chart.width / width;
    function readText(selector, styleSelector) {
        const element = overview.querySelector(selector);
        const style = getComputedStyle(styleSelector ? overview.querySelector(styleSelector) : element);
        // The on-screen balance can grow to 64px. Keep the approved PNG header at 44px or less.
        const fontSize = Math.min(parseFloat(style.fontSize), 44);
        context.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
        const text = element.hidden ? '' : element.textContent;
        return { text, font: context.font, fontSize, color: style.color, width: context.measureText(text).width };
    }
    const totalLabel = readText('.mf-total .mf-eyebrow');
    const total = readText('#mf-total-value');
    const changeLabel = readText('.mf-change .mf-eyebrow');
    const change = readText('#mf-change-value');
    const percent = readText('#mf-change-percent');
    const note = readText('#mf-change-note');
    const periodLabel = readText('#mf-period-label', '#mf-total-value');
    const periodDates = readText('#mf-period-dates');
    const padding = 16;
    const innerWidth = width - 2 * padding;
    const totalWidth = Math.max(totalLabel.width, total.width);
    const changeWidth = Math.max(changeLabel.width, change.width + 10 + percent.width, note.width);
    const stacked = totalWidth + 40 + changeWidth > innerWidth;
    const changeX = stacked ? padding : padding + totalWidth + 40;
    const changeY = stacked ? 100 : 16;
    const metricsHeight = changeY + (note.text ? 84 : 68);
    const periodWidth = Math.max(periodLabel.width, periodDates.width);
    const periodOnRight = !stacked && changeX + changeWidth + 40 + periodWidth <= width - padding;
    const periodY = periodOnRight ? 10 : metricsHeight;
    const datesY = periodY + periodLabel.fontSize + 6;
    const headerHeight = Math.ceil(Math.max(metricsHeight, datesY + periodDates.fontSize + 10) * scale);
    canvas.width = chart.width;
    canvas.height = headerHeight + chart.height;
    context.fillStyle = getComputedStyle(overview).getPropertyValue('--mf-bg');
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(chart, 0, headerHeight);
    context.scale(scale, scale);
    context.textBaseline = 'top';
    function draw(run, x, y, maxWidth = width - padding - x) {
        context.font = run.font;
        context.fillStyle = run.color;
        context.fillText(run.text, x, y, maxWidth);
    }
    draw(totalLabel, padding, 16);
    draw(total, padding, 36);
    draw(changeLabel, changeX, changeY);
    // Keep both figures on one line even for unusually long amounts in a narrow window.
    const changeScale = Math.min(1, (width - padding - changeX) / (change.width + 10 + percent.width));
    draw(change, changeX, changeY + 22, change.width * changeScale);
    draw(percent, changeX + (change.width + 10) * changeScale, changeY + 26, percent.width * changeScale);
    if (note.text) draw(note, changeX, changeY + 52);
    draw(periodLabel, periodOnRight ? width - padding - periodLabel.width : padding, periodY);
    draw(periodDates, periodOnRight ? width - padding - periodDates.width : padding, datesY);
    return canvas;
}
