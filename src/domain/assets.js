import { parseCSV, generateCSV } from './csv.js';
import { normalizeDate, addDays, addMonths, dayNumber } from './dates.js';

/** @typedef {{date: string, total: number, categories: Object<string, number|null>, fields: Object<string,string>, raw: string[]}} AssetRecord */

export function parseAmount(value) {
    const text = String(value ?? '').trim().replace(/[,¥￥円\s]/g, '');
    return /^[+-]?\d+(?:\.\d+)?$/.test(text) && Number.isFinite(Number(text)) ? Number(text) : null;
}

export function parseAssetCSV(text) {
    const [headers, ...rows] = parseCSV(text);
    if (!headers || headers.length < 2) throw new Error('資産CSVの列が不足しています');
    let invalidRows = 0;
    const records = rows.flatMap(raw => {
        const date = normalizeDate(raw[0]);
        const total = parseAmount(raw[1]);
        if (!date || total === null || raw.length !== headers.length) { invalidRows++; return []; }
        const categories = Object.fromEntries(headers.slice(2).flatMap((name, i) => name === '詳細' ? [] : [[name, parseAmount(raw[i + 2])]]));
        return [{ date, total, categories, raw, fields: Object.fromEntries(headers.map((header, i) => [header, raw[i]])) }];
    });
    return { headers, records: mergeRecords(records), invalidRows };
}

export function mergeRecords(...groups) {
    const byDate = new Map();
    for (const group of groups) for (const record of group) byDate.set(record.date, record);
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Inclusive calendar-date filtering. Display extraction never changes source data. */
export function selectRecords(records, { start, end }, granularity = 'daily', extraction = 'last') {
    const filtered = records.filter(record => record.date >= start && record.date <= end);
    if (granularity === 'daily' || extraction === 'all') return filtered;
    if (extraction !== 'last') return filtered.filter(record => Number(record.date.slice(8)) === Number(extraction));
    const lastByMonth = new Map();
    for (const record of filtered) {
        const key = record.date.slice(0, 7);
        if (!lastByMonth.has(key) || lastByMonth.get(key).date < record.date) lastByMonth.set(key, record);
    }
    return [...lastByMonth.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function changeBetween(previous, current) {
    if (previous == null || current == null) return { difference: null, percent: null };
    return { difference: current - previous, percent: previous === 0 ? null : (current - previous) / Math.abs(previous) * 100 };
}

export function summarize(records, period) {
    const endByPeriod = new Map();
    for (const record of records) {
        const key = record.date.slice(0, period === 'yearly' ? 4 : 7);
        if (!endByPeriod.has(key) || endByPeriod.get(key).date < record.date) endByPeriod.set(key, record);
    }
    return [...endByPeriod.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([label, record]) => {
        const previousKey = period === 'yearly' ? String(Number(label) - 1) : addMonths(`${label}-01`, -1).slice(0, 7);
        return { label, total: record.total, ...changeBetween(endByPeriod.get(previousKey)?.total, record.total) };
    });
}

export const MA_PERIODS = [{ days: 0, label: 'なし' }, { days: 10, label: '10日' }, { days: 20, label: '20日' }, { days: 30, label: '1ヶ月' }, { days: 90, label: '3ヶ月' }];
export const maLabel = days => MA_PERIODS.find(period => period.days === days)?.label || 'なし';

/** Average observations in a calendar window; don't invent values for missing days. */
export function movingAverage(source, displayed, days, failedMonths = []) {
    if (!Number.isInteger(days) || days < 1) throw new RangeError('移動平均の期間が正しくありません');
    const samples = mergeRecords(source).filter(record => Number.isFinite(record.total));
    const targets = displayed.map((record, index) => ({ date: record.date, index })).sort((a, b) => a.date.localeCompare(b.date));
    const result = Array(displayed.length).fill(null);
    let left = 0, right = 0, sum = 0;
    for (const { date, index } of targets) {
        const start = addDays(date, 1 - days);
        while (right < samples.length && samples[right].date <= date) sum += samples[right++].total;
        while (left < right && samples[left].date < start) sum -= samples[left++].total;
        const incomplete = failedMonths.some(month => month >= start.slice(0, 7) && month <= date.slice(0, 7));
        if (!incomplete && right > left) result[index] = Math.round(sum / (right - left));
    }
    return result;
}

/** Reference projection based on balance CAGR, including deposits and withdrawals. */
export function forecast(records, months = 60) {
    if (records.length < 2) return [];
    const first = records[0], last = records.at(-1);
    const years = (dayNumber(last.date) - dayNumber(first.date)) / 365.25;
    if (years <= 0 || first.total <= 0 || last.total < 0) return [];
    const rate = (last.total / first.total) ** (1 / years) - 1;
    if (!Number.isFinite(rate)) return [];
    const spread = Math.abs(rate) * 0.5;
    const scenarios = [['楽観', rate + spread], ['中立', rate], ['悲観', Math.max(-0.9999, rate - spread)]];
    const result = scenarios.map(([label, growth]) => ({
        label, growth,
        points: Array.from({ length: months }, (_, i) => ({ date: addMonths(last.date, i + 1), total: Math.round(last.total * (1 + growth) ** ((i + 1) / 12)) }))
    }));
    return result.every(scenario => scenario.points.every(point => Number.isFinite(point.total))) ? result : [];
}

/** Export exactly the displayed real observations, newest first; never zoom/prediction points. */
export function exportRows(headers, records) {
    return [headers, ...[...records].reverse().map(record => headers.map((header, index) => {
        if (record.fields && Object.hasOwn(record.fields, header)) return record.fields[header];
        if (index === 0) return record.date;
        if (index === 1) return record.total;
        return header in record.categories ? record.categories[header] ?? '' : '';
    }))];
}

export function exportCSV(headers, records) {
    return generateCSV(exportRows(headers, records));
}
