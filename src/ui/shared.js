export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const number = value => value == null ? '—' : new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 }).format(value);
export const currency = value => value == null ? '—' : `${value < 0 ? '−' : ''}¥${number(Math.abs(value))}`;
export const signedCurrency = value => value == null ? '—' : `${value > 0 ? '+' : ''}${currency(value)}`;
export const percent = value => value == null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;

const paths = {
    chart: '<path d="M3 3v18h18M5 16l5-6 4 3 7-9M17 4h4v4"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 2M18 18A8 8 0 0 1 5 16"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    chevron: '<path d="m5 9 7 7 7-7"/>',
    settings: '<path d="M4 7h16M4 17h16M8 4v6M16 14v6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>'
};
export const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.chart}</svg>`;

export function trapFocus(root, event) {
    if (event.key !== 'Tab') return;
    const elements = [...root.querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')]
        .filter(element => !element.disabled && element.getClientRects().length && !element.closest('[hidden]'));
    const first = elements[0], last = elements.at(-1);
    if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}
