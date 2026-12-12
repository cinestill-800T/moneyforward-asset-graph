export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const number = value => value == null ? '—' : new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 }).format(value);
export const currency = value => value == null ? '—' : `${value < 0 ? '−' : ''}¥${number(Math.abs(value))}`;
export const signedCurrency = value => value == null ? '—' : `${value > 0 ? '+' : ''}${currency(value)}`;
export const percent = value => value == null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;

const paths = {
    layers: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    bars: '<path d="M5 19v-7m7 7V4m7 15V9" stroke-width="3.3"/>',
    calendar: '<rect x="3.4" y="5" width="17.2" height="16" rx="3"/><path d="M7.7 3v4m8.6-4v4M4 10h16m-12 4h.1m3.9 0h.1m3.9 0h.1M8 17.5h.1m3.9 0h.1"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9.5h18M3 14.5h18M9.5 9.5V20"/>',
    moon: '<path d="M20.9 14A9 9 0 0 1 10 3.1 9.05 9.05 0 1 0 20.9 14Z"/>',
    trend: '<path d="m5.5 18.5 13-13M6 5.5h12.5V18" stroke-width="2.4"/>',
    chart: '<path d="m3.5 18 5.8-7 4.8 3.6L20.5 6"/><circle cx="20.5" cy="6" r="1" fill="currentColor" stroke="none"/>',
    refresh: '<path d="M20 4.5v5h-5M4 19.5v-5h5M19.3 9.3a7.5 7.5 0 0 0-12.8-3M4.7 14.7a7.5 7.5 0 0 0 12.8 3"/>',
    download: '<path d="M12 3.5v11m-4-4 4 4 4-4M4.5 16v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
    close: '<path d="m6.5 6.5 11 11m-11 0 11-11"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    settings: '<path d="M3.5 7h5m4 0h8M3.5 17h10m4 0h3M9 4.5v5m8 5v5"/>',
    sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'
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
