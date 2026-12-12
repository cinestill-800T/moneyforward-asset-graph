import assert from 'node:assert/strict';
import test from 'node:test';
import { createAssetRepository } from '../src/api/client.js';
import { createAssetCache, clearCache } from '../src/api/cache.js';
import { createSettingsStore } from '../src/core/config.js';
const storage = () => {
    const values = {};
    return { values, async get(key) { return key === null ? { ...values } : { [key]: values[key] }; }, async set(entries) { Object.assign(values, entries); }, async remove(keys) { for (const key of keys) delete values[key]; } };
};
const csv = date => `Date,Total\n${date},1000`;
function fixture(failMonth, options = {}) {
    const requests = [];
    const cache = createAssetCache(storage(), () => new Date(2026, 9, 9));
    const repository = createAssetRepository({ cache, ...options, fetcher: async (url, { signal }) => {
        signal?.throwIfAborted();
        const date = url.match(/list\/(\d{4}-\d{2}-\d{2})/)[1]; requests.push(date.slice(0, 7));
        return new Response(csv(date), { status: date.startsWith(failMonth || 'impossible') ? 503 : 200 });
    } });
    return { requests, repository };
}
test('year comparison requests only the matching months and shares boundary and moving-average months', async () => {
    const { repository, requests } = fixture();
    await repository.loadRange({ start: '2024-02-01', end: '2024-02-29', compareYear: true });
    assert.deepEqual(requests, ['2024-02', '2023-02']);
    requests.length = 0;
    await repository.loadRange({ start: '2024-01-01', end: '2024-12-31', compareYear: true, force: true });
    assert.equal(new Set(requests).size, 24);
    assert.equal(requests.length, 24);
    requests.length = 0;
    await repository.loadRange({ start: '2024-03-15', end: '2025-03-15', compareYear: true, lookbackDays: 90, force: true });
    assert.equal(requests.length, 25);
    assert.equal(new Set(requests).size, 25);
    assert.equal(requests.sort()[0], '2023-03');
    assert.equal(requests.at(-1), '2025-03');
});
test('comparison data cannot add old categories to the current CSV', async () => {
    const repository = createAssetRepository({ cache: createAssetCache(storage()), fetcher: async url => {
        const date = url.match(/list\/(\d{4}-\d{2}-\d{2})/)[1];
        return new Response(`Date,Total,${date.startsWith('2023') ? 'Former' : 'Current'}\n${date},100,100`);
    } });
    const result = await repository.loadRange({ start: '2024-01-01', end: '2024-01-31', compareYear: true, lookbackDays: 20 });
    assert.equal(result.records.length, 3);
    assert.deepEqual(result.headers, ['Date', 'Total', 'Current']);
});
test('daily load requests only its month; historical cache and force refresh share path', async () => {
    const { repository, requests } = fixture();
    const query = { start: '2026-01-01', end: '2026-01-31' };
    const result = await repository.loadRange(query);
    assert.deepEqual(requests, ['2026-01']); assert.equal(result.records.length, 1);
    await repository.loadRange(query); assert.equal(requests.length, 1);
    await repository.loadRange({ ...query, force: true }); assert.equal(requests.length, 2);
});
test('partial CSV responses do not replace a complete month or persist after retry', async () => {
    const store = storage();
    const cache = createAssetCache(store, () => new Date(2026, 9, 9));
    const complete = csv('2026-01-31');
    const partial = csv('2026-01-01') + '\n2026-01-31,bad';
    const query = { start: '2026-01-01', end: '2026-01-31' };
    let response = partial;
    const repository = createAssetRepository({ cache, fetcher: async () => new Response(response) });
    await cache.set('2026-01', complete, '2026-02-01T00:00:00Z');
    const result = await repository.loadRange({ ...query, force: true });
    assert.equal(result.failures[0].kind, 'format');
    assert.deepEqual(result.records.map(record => record.date), ['2026-01-01']);
    assert.equal((await cache.get('2026-01')).csv, complete);
    // Bad entries persisted by earlier versions must not make the error permanent.
    await cache.set('2026-01', partial, '2026-02-02T00:00:00Z');
    response = complete;
    const retry = await repository.loadRange(query);
    assert.deepEqual(retry.failures, []);
    assert.deepEqual(retry.records.map(record => record.date), ['2026-01-31']);
    assert.equal((await cache.get('2026-01')).csv, complete);
});
test('wrong-month CSV cannot replace a valid cache and a bad cached month is fetched again', async () => {
    const cache = createAssetCache(storage(), () => new Date(2026, 9, 9));
    const january = csv('2026-01-31'), february = csv('2026-02-28');
    let response = february;
    const repository = createAssetRepository({ cache, fetcher: async () => new Response(response) });
    await cache.set('2026-01', january, 'before');
    const wrong = await repository.loadRange({ start: '2026-01-01', end: '2026-01-31', force: true });
    assert.equal(wrong.failures[0].kind, 'format');
    assert.deepEqual(wrong.records, []);
    assert.equal((await cache.get('2026-01')).csv, january);
    await cache.set('2026-01', february, 'before');
    response = january + '\n2026-02-01,2000';
    const recovered = await repository.getMonth('2026-01');
    assert.deepEqual(recovered.records.map(record => record.date), ['2026-01-31']);
    assert.equal((await cache.get('2026-01')).csv, response);
});
test('cancellation during cache lookup cannot return a cached month', async () => {
    const controller = new AbortController();
    const cache = { async get() { controller.abort(); return { csv: csv('2026-01-31') }; } };
    const repository = createAssetRepository({ cache, fetcher: () => assert.fail('unexpected network request') });
    await assert.rejects(repository.getMonth('2026-01', { signal: controller.signal }), { name: 'AbortError' });
});
test('90 day history crosses year boundary and identifies a partial failure', async () => {
    const { repository, requests } = fixture('2025-12');
    const result = await repository.loadRange({ start: '2026-01-01', end: '2026-01-31', lookbackDays: 90 });
    assert.deepEqual(requests.sort(), ['2025-10', '2025-11', '2025-12', '2026-01']);
    assert.equal(result.failures[0].month, '2025-12'); assert.equal(result.failures[0].kind, 'http');
    assert.equal(result.records.at(-1).date, '2026-01-31');
});
test('abort does not lock future requests', async () => {
    const { repository } = fixture(); const controller = new AbortController(); controller.abort();
    await assert.rejects(repository.loadRange({ start: '2026-01-01', end: '2026-01-31', signal: controller.signal }), { name: 'AbortError' });
    assert.ok((await repository.getMonth('2026-02')).records.length);
});
test('bounded concurrency and cancellation of active work', async () => {
    let active = 0, maximum = 0;
    const repository = createAssetRepository({ concurrency: 3, cache: { get: async () => null, set: async () => {} }, fetcher: async (url, { signal }) => {
        active++; maximum = Math.max(maximum, active);
        try { await new Promise((resolve, reject) => { const timer = setTimeout(resolve, 15); signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true }); }); }
        finally { active--; }
        return new Response(csv(url.match(/list\/(.*?)\/monthly/)[1]));
    } });
    await repository.loadRange({ start: '2025-01-01', end: '2025-12-31' }); assert.equal(maximum, 3);
    const controller = new AbortController();
    const loading = repository.loadRange({ start: '2025-01-01', end: '2025-12-31', signal: controller.signal });
    setTimeout(() => controller.abort(), 1);
    await assert.rejects(loading, { name: 'AbortError' }); assert.equal(active, 0);
});
test('login HTML, malformed CSV, and valid empty CSV are distinct', async () => {
    for (const [body, type, expected] of [['<!doctype html><html>login', 'text/html', 'auth'], ['Date,Total\n"bad', 'text/csv', 'format'], ['Date,Total\n', 'text/csv', null]]) {
        const repository = createAssetRepository({ cache: { get: async () => null, set: async () => {} }, fetcher: async () => new Response(body, { headers: { 'content-type': type } }) });
        const result = await repository.loadRange({ start: '2026-01-01', end: '2026-01-31' });
        assert.equal(result.failures[0]?.kind || null, expected); assert.deepEqual(result.records, []);
    }
});
test('cache current month always fresh; legacy data reusable; clearing retains settings', async () => {
    const store = storage();
    const cache = createAssetCache(store, () => new Date(2026, 9, 9));
    await cache.set('2026-10', csv('2026-10-09'), 'now'); assert.equal(await cache.get('2026-10'), null);
    store.values['mf_cache_2026-01-31'] = csv('2026-01-31');
    assert.equal((await cache.get('2026-01')).csv, csv('2026-01-31'));
    store.values.mf_settings_v1 = { dark: false }; store.values.unrelated = 'retain';
    await cache.set('2026-02', csv('2026-02-28'), 'then');
    assert.equal(await clearCache(store), 2);
    assert.deepEqual(store.values, { mf_settings_v1: { dark: false }, unrelated: 'retain' });
});
test('settings migrate only after save succeeds; bad save preserves current settings', async () => {
    const store = storage(); const legacyValues = { mf_ext_theme: '{"color1":"#123456"}', mf_ext_dark_mode: 'false' };
    const legacy = { getItem: key => legacyValues[key] ?? null, removeItem: key => delete legacyValues[key] };
    const settings = createSettingsStore(store, legacy);
    assert.equal((await settings.load()).dark, false); assert.equal(settings.get().theme.color1, '#123456');
    assert.deepEqual(legacyValues, {});
    store.set = async () => { throw new Error('quota'); };
    await assert.rejects(settings.save({ dark: true })); assert.equal(settings.get().dark, false);
    const original = { mf_ext_dark_mode: 'false' };
    await assert.rejects(createSettingsStore({ get: async () => ({}), set: store.set }, { getItem: key => original[key], removeItem: key => delete original[key] }).load());
    assert.equal(original.mf_ext_dark_mode, 'false');
});
test('cache storage failure permits live results and reports persistence warning', async () => {
    const repository = createAssetRepository({ cache: { get: async () => { throw Error('storage'); }, set: async () => { throw Error('quota'); } }, fetcher: async () => new Response(csv('2026-01-31')) });
    const result = await repository.loadRange({ start: '2026-01-01', end: '2026-01-31' });
    assert.equal(result.records.length, 1); assert.equal(result.cacheWarning, true);
});
