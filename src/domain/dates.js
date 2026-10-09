const DAY_MS = 86400000;

/** Normalize a calendar date without timezone conversion. */
export function normalizeDate(value) {
    const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value ?? '').trim());
    if (!match) return null;
    const [, year, month, day] = match.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return date.toISOString().slice(0, 10);
}

export function dayNumber(value) {
    const date = normalizeDate(value);
    return date ? Date.parse(date) / DAY_MS : NaN;
}

export function today(now = new Date()) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addDays(value, days) {
    return new Date((dayNumber(value) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** Clamp the day to the destination month instead of overflowing into another month. */
export function addMonths(value, months) {
    const date = new Date(dayNumber(value) * DAY_MS);
    const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    first.setUTCDate(Math.min(date.getUTCDate(), last));
    return first.toISOString().slice(0, 10);
}

export function monthEnd(month) {
    return addDays(addMonths(`${month}-01`, 1), -1);
}

export function monthsBetween(start, end) {
    if (!normalizeDate(start) || !normalizeDate(end) || start > end) throw new RangeError('期間が正しくありません');
    const months = [];
    for (let date = `${start.slice(0, 7)}-01`; date.slice(0, 7) <= end.slice(0, 7); date = addMonths(date, 1)) {
        months.push(date.slice(0, 7));
    }
    return months;
}

export function formatDisplayDate(value) {
    return value?.replaceAll('-', '/') || '—';
}
