import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVadDetector } from '../vadDetector.helpers.mjs';

test('detects a clean burst with quiet on both sides', () => {
    const det = createVadDetector();
    const bursts = [];

    for (let t = 0; t < 2000; t += 250) det.feed(t, -55, b => bursts.push(b));
    for (let t = 2000; t < 6000; t += 250) det.feed(t, -30, b => bursts.push(b));
    for (let t = 6000; t < 8000; t += 250) det.feed(t, -55, b => bursts.push(b));

    assert.equal(bursts.length, 1, 'expected exactly one burst');
    assert.ok(bursts[0].startMs >= 2000 && bursts[0].startMs <= 2300);
    assert.ok(bursts[0].endMs >= 5800 && bursts[0].endMs <= 6300);
});

test('rejects a short burst under 3s', () => {
    const det = createVadDetector();
    const bursts = [];
    for (let t = 0; t < 1500; t += 250) det.feed(t, -55, b => bursts.push(b));
    for (let t = 1500; t < 3000; t += 250) det.feed(t, -30, b => bursts.push(b));
    for (let t = 3000; t < 5000; t += 250) det.feed(t, -55, b => bursts.push(b));
    assert.equal(bursts.length, 0);
});

test('rejects a burst with no quiet before it', () => {
    const det = createVadDetector();
    const bursts = [];
    for (let t = 0; t < 5000; t += 250) det.feed(t, -30, b => bursts.push(b));
    for (let t = 5000; t < 7000; t += 250) det.feed(t, -55, b => bursts.push(b));
    assert.equal(bursts.length, 0);
});

test('reset clears state', () => {
    const det = createVadDetector();
    const bursts = [];
    for (let t = 0; t < 2000; t += 250) det.feed(t, -55, b => bursts.push(b));
    for (let t = 2000; t < 6000; t += 250) det.feed(t, -30, b => bursts.push(b));
    det.reset();
    for (let t = 6000; t < 8000; t += 250) det.feed(t, -55, b => bursts.push(b));
    assert.equal(bursts.length, 0);
});
