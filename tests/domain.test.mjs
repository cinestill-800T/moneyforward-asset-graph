import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCSV, generateCSV } from '../src/domain/csv.js';
import { normalizeDate, addMonths, monthsBetween, addDays } from '../src/domain/dates.js';
import { parseAssetCSV, selectRecords, previousYearPoints, summarize, exportCSV } from '../src/domain/assets.js';
import { createGraphState, reduceGraphState, resolveRange, PERIODS } from '../src/features/graph-state.js';
test('previous-year values align by actual dates or by final monthly observations, never by row index', () => {
    const source = ['2023-02-28', '2023-02-27', '2023-03-01', '2024-02-29'].map(date => ({ date }));
    const displayed = ['2024-02-29', '2024-03-01', '2024-04-01', '2025-02-28'].map(date => ({ date }));
    assert.deepEqual(previousYearPoints(source, displayed, 'daily', 'last'), [null, source[2], null, null]);
    assert.deepEqual(previousYearPoints(source, displayed, 'monthly', 'last'), [source[0], source[2], null, source[3]]);
    assert.deepEqual(previousYearPoints(source, displayed, 'monthly', '29'), [null, source[2], null, null]);
});
test('previous-year comparison is opt-in and turns off outside supported periods or total mode', () => {
    const enable = state => reduceGraphState(state, { type: 'compareYear', value: true });
    const initial = createGraphState();
    assert.equal(enable(initial).compareYear, false);
    const annual = enable(reduceGraphState(initial, { type: 'period', value: '1' }));
    assert.equal(annual.compareYear, true);
    assert.equal(reduceGraphState(annual, { type: 'period', value: 'ytd' }).compareYear, false);
    assert.equal(reduceGraphState(annual, { type: 'mode', value: 'stacked' }).compareYear, false);
    assert.equal(enable(reduceGraphState(initial, { type: 'periodKind', value: 'year' })).compareYear, true);
    assert.equal(enable(reduceGraphState(initial, { type: 'granularity', value: 'daily' })).compareYear, true);
});
test('CSV quotes, multiline fields, BOM and CRLF round-trip with original detail', () => {
    const rows = [['日付', '合計', '現金', '詳細'], ['2024/1/1', '1,200', '1,200', '名称,"quoted"\r\nnext line']];
    assert.deepEqual(parseCSV('\uFEFF' + generateCSV(rows) + '\r\n'), rows);
    const parsed = parseAssetCSV(generateCSV(rows));
    assert.equal(parsed.records[0].total, 1200); assert.deepEqual(parsed.records[0].categories, { 現金: 1200 });
    assert.deepEqual(parseCSV(exportCSV(parsed.headers, parsed.records)), rows);
    assert.throws(() => parseCSV('"unclosed'));
});
test('calendar math clamps leap days and never overflows month ends', () => {
    assert.equal(normalizeDate('2024/2/29'), '2024-02-29'); assert.equal(normalizeDate('2023-02-29'), null);
    assert.equal(addMonths('2024-01-31', 1), '2024-02-29'); assert.equal(addMonths('2024-02-29', 12), '2025-02-28');
    assert.equal(addDays('2024-03-01', -1), '2024-02-29');
    assert.deepEqual(monthsBetween('2023-12-31', '2024-02-01'), ['2023-12', '2024-01', '2024-02']);
});
test('range is inclusive in Japan timezone and month extraction uses real last observation', () => {
    const { records } = parseAssetCSV('Date,Total\n2024-01-01,100\n2024-01-28,200\n2024-02-01,300');
    assert.deepEqual(selectRecords(records, { start: '2024-01-01', end: '2024-01-28' }).map(record => record.total), [100, 200]);
    assert.deepEqual(selectRecords(records, { start: '2024-01-01', end: '2024-02-01' }, 'monthly').map(record => record.total), [200, 300]);
});
test('missing prior calendar period and zero balances do not produce bogus percentages', () => {
    const { records } = parseAssetCSV('Date,Total\n2024-01-31,0\n2024-02-29,100\n2024-04-30,200');
    const summary = summarize(records, 'monthly');
    assert.equal(summary[0].difference, null); assert.equal(summary[1].difference, 100); assert.equal(summary[1].percent, null);
});
test('graph periods remain 1, 3, 5, 10 years and all (20 years); custom start included', () => {
    assert.deepEqual(PERIODS.map(period => period.value), ['ytd', '1', '3', '5', '10', 'all']);
    const now = new Date(2026, 9, 9), state = createGraphState(now);
    assert.deepEqual(resolveRange(state, now), { start: '2016-10-09', end: '2026-10-09' });
    state.period.years = 'all'; assert.equal(resolveRange(state, now).start, '2006-10-09');
    state.period = { ...state.period, kind: 'range', start: '2024-01-01', end: '2024-02-01' };
    assert.deepEqual(resolveRange(state, now), { start: '2024-01-01', end: '2024-02-01' });
});
test('year to date runs from January 1 through today, including the year rollover and leap day', () => {
    const endOfYear = new Date(2025, 11, 31, 23, 59);
    const daily = reduceGraphState(createGraphState(endOfYear), { type: 'month', value: '2025-11' });
    const state = reduceGraphState(daily, { type: 'period', value: 'ytd' });
    assert.equal(state.granularity, 'monthly');
    assert.deepEqual(resolveRange(state, endOfYear), { start: '2025-01-01', end: '2025-12-31' });
    assert.deepEqual(resolveRange(state, new Date(2026, 0, 1)), { start: '2026-01-01', end: '2026-01-01' });
    assert.deepEqual(resolveRange(state, new Date(2028, 1, 29)), { start: '2028-01-01', end: '2028-02-29' });
});
test('selected monthly day survives period and daily/monthly switches; default is current day', () => {
    let state = createGraphState(new Date(2026, 9, 10));
    assert.equal(state.extraction, '10');
    state = reduceGraphState(state, { type: 'extraction', value: '15' });
    for (const action of [{ type: 'period', value: '3' }, { type: 'period', value: 'ytd' }, { type: 'granularity', value: 'daily' },
        { type: 'month', value: '2024-02' }, { type: 'granularity', value: 'monthly' }]) {
        state = reduceGraphState(state, action);
        assert.equal(state.extraction, '15');
    }
    assert.equal(createGraphState(new Date(2026, 0, 31)).extraction, '31');
});
test('monthly exact day extraction includes range boundaries and never substitutes missing dates', () => {
    const { records } = parseAssetCSV('Date,Total\n2024-01-15,100\n2024-01-31,110\n2024-02-15,200\n2024-02-29,210\n2024-03-15,300\n2024-03-31,310');
    const range = { start: '2024-01-15', end: '2024-03-15' };
    assert.deepEqual(selectRecords(records, range, 'monthly', '15').map(record => record.date), ['2024-01-15', '2024-02-15', '2024-03-15']);
    assert.deepEqual(selectRecords(records, range, 'monthly', '31').map(record => record.date), ['2024-01-31']);
    assert.deepEqual(selectRecords(records, range, 'monthly', '29').map(record => record.date), ['2024-02-29']);
    assert.deepEqual(selectRecords(records, range, 'monthly', 'last').map(record => record.date), ['2024-01-31', '2024-02-29', '2024-03-15']);
    assert.equal(selectRecords(records, range, 'monthly', 'all').length, 5);
    assert.equal(selectRecords(records, range, 'daily', '15').length, 5);
});
