import assert from 'node:assert/strict';
import test from 'node:test';
import { movingAverage, MA_PERIODS, parseAssetCSV } from '../src/domain/assets.js';
import { addDays } from '../src/domain/dates.js';
const daily = (start, count) => Array.from({ length: count }, (_, i) => ({ date: addDays(start, i), total: (i + 1) * 100, categories: {} }));
for (const { days, label } of MA_PERIODS.filter(period => period.days)) {
    test(`${label}: ${days} calendar days before month-end display extraction`, () => {
        const records = daily('2024-01-01', 100);
        assert.deepEqual(movingAverage(records, [records[99]], days), [Math.round((101 - days + 100) * 100 / 2)]);
    });
}
test('sparse dates exclude old and future observations', () => {
    const records = [{ date: '2026-06-01', total: 100 }, { date: '2026-06-20', total: 200 }, { date: '2026-06-29', total: 400 }, { date: '2026-06-30', total: 9000 }];
    assert.deepEqual(movingAverage(records, [{ date: '2026-06-29' }], 10), [300]);
});
test('leap day and year boundaries', () => {
    assert.deepEqual(movingAverage(daily('2024-02-20', 12), [{ date: '2024-03-01' }], 10), [650]);
    assert.deepEqual(movingAverage(daily('2025-12-25', 12), [{ date: '2026-01-04' }], 10), [650]);
});
test('partial history and duplicates preserve target order without mutating input', () => {
    const records = [{ date: '2026-06-03', total: 300 }, { date: '2026-06-01', total: 100 }, { date: '2026-06-01', total: 100 }];
    const snapshot = JSON.stringify(records);
    assert.deepEqual(movingAverage(records, [{ date: '2026-06-03' }, { date: '2026-06-01' }, { date: '2026-05-01' }], 20), [200, 100, null]);
    assert.equal(JSON.stringify(records), snapshot);
});
test('invalid values excluded, zero retained, failed windows explicitly missing', () => {
    const { records, invalidRows } = parseAssetCSV('Date,Total\n2026-06-01,\n2026-06-02,bad\n2026-06-03,0\n2026-06-04,200\n2026-02-30,9000');
    assert.equal(invalidRows, 3);
    assert.deepEqual(movingAverage(records, [records.at(-1)], 20), [100]);
    assert.deepEqual(movingAverage(records, [records.at(-1)], 20, ['2026-05']), [null]);
    assert.deepEqual(movingAverage(records, [records.at(-1)], 2, ['2026-05']), [100]);
});
test('invalid lengths reject', () => {
    for (const value of [0, NaN, -10, 1.5]) assert.throws(() => movingAverage([], [], value), RangeError);
});
