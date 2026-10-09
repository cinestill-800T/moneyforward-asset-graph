import { getStorage } from '../core/storage.js';
import { monthEnd, today } from '../domain/dates.js';
import { generateCSV } from '../domain/csv.js';

const PREFIX = 'mf_assets_v1_';
const isCacheKey = key => key.startsWith(PREFIX) || key.startsWith('mf_cache_') || key.startsWith('mf_daily_');

export function createAssetCache(storage = getStorage(), now = () => new Date()) {
    return {
        async get(month) {
            if (month >= today(now()).slice(0, 7)) return null;
            const key = PREFIX + month;
            const saved = (await storage.get(key))[key];
            if (typeof saved?.csv === 'string') return saved;
            // Reuse older caches without deleting the user's existing data.
            const oldKey = `mf_cache_${monthEnd(month)}`;
            const legacy = (await storage.get(oldKey))[oldKey];
            if (typeof legacy === 'string') return { csv: legacy, fetchedAt: null };
            const [year, number] = month.split('-').map(Number);
            const dailyKey = `mf_daily_${year}_${number}`;
            const daily = (await storage.get(dailyKey))[dailyKey];
            if (typeof daily === 'string') {
                try {
                    const data = JSON.parse(daily);
                    if (Array.isArray(data.headers) && Array.isArray(data.rows)) return { csv: generateCSV([data.headers, ...data.rows]), fetchedAt: null };
                } catch { /* Malformed cache entries are refreshed normally. */ }
            }
            return null;
        },
        async set(month, csv, fetchedAt) {
            if (month < today(now()).slice(0, 7)) await storage.set({ [PREFIX + month]: { csv, fetchedAt } });
        }
    };
}

export async function getCacheSize(storage = getStorage()) {
    const values = await storage.get(null);
    const keys = Object.keys(values).filter(isCacheKey);
    const bytes = storage.getBytesInUse ? await storage.getBytesInUse(keys)
        : new TextEncoder().encode(JSON.stringify(Object.fromEntries(keys.map(key => [key, values[key]])))).length;
    return { count: keys.length, size: (bytes / 1024).toFixed(1) };
}

export async function clearCache(storage = getStorage()) {
    const values = await storage.get(null);
    const keys = Object.keys(values).filter(isCacheKey);
    if (keys.length) await storage.remove(keys);
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (isCacheKey(key)) localStorage.removeItem(key);
        }
    } catch { /* Site storage can be unavailable. */ }
    return keys.length;
}
