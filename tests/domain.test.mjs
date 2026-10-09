import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCSV, generateCSV } from '../src/domain/csv.js';
import { normalizeDate, addMonths, monthsBetween, addDays } from '../src/domain/dates.js';
import { parseAssetCSV, selectRecords, summarize, forecast, exportCSV } from '../src/domain/assets.js';
import { createGraphState, resolveRange, PERIODS } from '../src/features/graph-state.js';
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
test('falling-balance projections preserve optimistic/neutral/pessimistic ordering', () => {
    const scenarios = forecast([{ date: '2023-01-31', total: 1000 }, { date: '2024-01-31', total: 800 }]);
    assert.equal(scenarios[0].points[0].date, '2024-02-29');
    assert.ok(scenarios[0].points.at(-1).total >= scenarios[1].points.at(-1).total);
    assert.ok(scenarios[1].points.at(-1).total >= scenarios[2].points.at(-1).total);
    assert.deepEqual(forecast([{ date: '2023-01-01', total: 0 }, { date: '2024-01-01', total: 100 }]), []);
});
test('graph periods remain 1, 3, 5, 10 years and all (20 years); custom start included', () => {
    assert.deepEqual(PERIODS.map(period => period.value), ['1', '3', '5', '10', 'all']);
    const now = new Date(2026, 9, 9), state = createGraphState(now);
    assert.deepEqual(resolveRange(state, now), { start: '2016-10-09', end: '2026-10-09' });
    state.period.years = 'all'; assert.equal(resolveRange(state, now).start, '2006-10-09');
    state.period = { ...state.period, kind: 'range', start: '2024-01-01', end: '2024-02-01' };
    assert.deepEqual(resolveRange(state, now), { start: '2024-01-01', end: '2024-02-01' });
});
