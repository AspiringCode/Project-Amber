import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSegmentForOffset } from '../ambientRecorder.helpers.mjs';

const segs = [
    { id: 'seg-0', uri: 'a', startedAt: 0, startOffsetMs: 0, durationMs: 30000, sequenceIndex: 0 },
    { id: 'seg-1', uri: 'b', startedAt: 0, startOffsetMs: 30000, durationMs: 30000, sequenceIndex: 1 },
    { id: 'seg-2', uri: 'c', startedAt: 0, startOffsetMs: 60000, durationMs: 12000, sequenceIndex: 2 },
];

test('hits first segment at zero', () => {
    assert.equal(findSegmentForOffset(segs, 0).id, 'seg-0');
});

test('hits middle segment', () => {
    assert.equal(findSegmentForOffset(segs, 45000).id, 'seg-1');
});

test('hits boundary inclusively at start, exclusively at end', () => {
    assert.equal(findSegmentForOffset(segs, 30000).id, 'seg-1');
    assert.equal(findSegmentForOffset(segs, 29999).id, 'seg-0');
});

test('hits last segment near end', () => {
    assert.equal(findSegmentForOffset(segs, 71999).id, 'seg-2');
});

test('past last segment returns null', () => {
    assert.equal(findSegmentForOffset(segs, 72000), null);
    assert.equal(findSegmentForOffset(segs, 999999), null);
});

test('empty array returns null', () => {
    assert.equal(findSegmentForOffset([], 0), null);
});
