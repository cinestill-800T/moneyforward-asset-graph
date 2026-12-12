import { createAssetCache } from './cache.js';
import { addDays, addMonths, monthsBetween, monthEnd } from '../domain/dates.js';
import { mergeRecords, parseAssetCSV } from '../domain/assets.js';

export class AssetRequestError extends Error {
    constructor(kind, message) { super(message); this.name = 'AssetRequestError'; this.kind = kind; }
}

function parseMonth(csv, month) {
    const data = parseAssetCSV(csv);
    const records = data.records.filter(record => record.date.startsWith(month));
    // A header-only response is valid. Rows exclusively from another month are not.
    if (data.records.length && !records.length) throw new Error('取得したCSVの年月が指定した月と異なります');
    return { ...data, records };
}

/** Shared month repository. Requests are abortable and have no global lock. */
export function createAssetRepository({ fetcher = (...args) => fetch(...args), cache = createAssetCache(), concurrency = 6, now = () => new Date() } = {}) {
    async function getMonth(month, { force = false, signal } = {}) {
        signal?.throwIfAborted();
        if (!force) {
            try {
                const saved = await cache.get(month);
                signal?.throwIfAborted();
                if (saved) {
                    const data = parseMonth(saved.csv, month);
                    if (!data.invalidRows) return { ...data, fetchedAt: saved.fetchedAt };
                }
            } catch {
                signal?.throwIfAborted();
                // Storage failure must not prevent a live request.
            }
        }
        const response = await fetcher(`https://moneyforward.com/bs/history/list/${monthEnd(month)}/monthly/csv`, { credentials: 'same-origin', signal });
        if (response.status === 401 || response.status === 403) throw new AssetRequestError('auth', 'MoneyForwardのログイン状態を確認してください');
        if (!response.ok) throw new AssetRequestError('http', `取得に失敗しました（HTTP ${response.status}）`);
        const text = new TextDecoder('shift_jis').decode(await response.arrayBuffer());
        signal?.throwIfAborted();
        if (/text\/html/i.test(response.headers?.get('content-type') || '') || /^\s*(?:<!doctype\s+html|<html)/i.test(text)) {
            throw new AssetRequestError('auth', 'CSVを取得できません。MoneyForwardのログイン状態を確認してください');
        }
        let data;
        try { data = parseMonth(text, month); }
        catch (error) { throw new AssetRequestError('format', error.message); }
        const fetchedAt = now().toISOString();
        let cacheWarning = false;
        // Display valid rows with a warning, but never replace a complete month with a partial CSV.
        if (!data.invalidRows) {
            try { await cache.set(month, text, fetchedAt); } catch { cacheWarning = true; }
        }
        signal?.throwIfAborted();
        return { ...data, fetchedAt, cacheWarning };
    }

    async function loadRange({ start, end, lookbackDays = 0, compareYear = false, force = false, signal, onProgress = () => {} }) {
        const current = monthsBetween(lookbackDays ? addDays(start, 1 - lookbackDays) : start, end);
        // A daily comparison needs only one extra month. Rolling years share a boundary month.
        const previous = compareYear ? monthsBetween(addMonths(start, -12), addMonths(end, -12)) : [];
        const months = [...new Set([...current, ...previous])];
        const results = new Array(months.length);
        const failures = [];
        let cursor = 0, completed = 0;
        async function worker() {
            while (cursor < months.length) {
                signal?.throwIfAborted();
                const index = cursor++, month = months[index];
                try {
                    const data = await getMonth(month, { force, signal });
                    results[index] = data;
                    if (data.invalidRows) failures.push({ month, kind: 'format', message: `${data.invalidRows}件の不正な行を除外しました` });
                } catch (error) {
                    if (signal?.aborted || error.name === 'AbortError') throw error;
                    failures.push({ month, kind: error.kind || 'network', message: error.kind ? error.message : '通信に失敗しました' });
                }
                completed++;
                onProgress({ completed, total: months.length });
            }
        }
        await Promise.all(Array.from({ length: Math.min(concurrency, months.length) }, worker));
        signal?.throwIfAborted();
        const valid = results.filter(Boolean);
        // Comparison and moving-average history must not add columns to the exported range.
        const visible = results.slice(current.indexOf(start.slice(0, 7)), current.length);
        const headers = [...new Set(visible.flatMap(result => result?.headers ?? []))];
        const timestamps = valid.map(result => result.fetchedAt).filter(Boolean).sort();
        return {
            headers, records: mergeRecords(...valid.map(result => result.records)), failures,
            fetchedAt: timestamps.at(-1) || null,
            cacheWarning: valid.some(result => result.cacheWarning), requestedMonths: months
        };
    }
    return { getMonth, loadRange };
}

export const assetRepository = createAssetRepository();
