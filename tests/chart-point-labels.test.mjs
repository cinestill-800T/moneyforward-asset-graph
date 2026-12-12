import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPointAmount, labelIndices } from '../src/features/chart-point-labels.js';

test('amount labels separate thousands and keep the sign and compact units', () => {
    assert.equal(formatPointAmount(12846320), '1,285万');
    assert.equal(formatPointAmount(1548200, true), '+155万');
    assert.equal(formatPointAmount(-1548200, true), '-155万');
    assert.equal(formatPointAmount(123456789), '1.2億');
    assert.equal(formatPointAmount(1234, true), '+1,234');
    assert.equal(formatPointAmount(0, true), '0');
});

test('one year of monthly observations fits on desktop and samples evenly on phones', () => {
    assert.deepEqual(labelIndices(0, 12, 1060), Array.from({ length: 13 }, (_, i) => i));
    assert.deepEqual(labelIndices(0, 12, 352), [0, 3, 6, 9, 12]);
});

test('samples follow the visible window and always keep the boundaries when zoomed', () => {
    assert.deepEqual(labelIndices(35, 38, 352), [35, 36, 37, 38]);
    assert.deepEqual(labelIndices(4, 4, 352), [4]);
    assert.deepEqual(labelIndices(0, -1, 352), []);
    const sample = labelIndices(156, 7231, 1184);
    assert.equal(sample[0], 156);
    assert.equal(sample.at(-1), 7231);
    assert.ok(sample.length < 20 && sample.every((index, i) => !i || index > sample[i - 1]));
});
