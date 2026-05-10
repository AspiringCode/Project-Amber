import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createEntryMoment,
    createKeywordMoment,
    createVadMoment,
    mergeOverlap,
} from '../momentBus.helpers.mjs';

test('creates entry moments with stable ids', () => {
    const moment = createEntryMoment({
        id: 'e-1',
        type: 'note',
        timestamp: 1000,
        text: 'important design note',
    });

    assert.equal(moment.id, 'moment-entry-e-1');
    assert.equal(moment.kind, 'entry');
    assert.equal(moment.text, 'important design note');
});

test('creates vad moments with timing fields', () => {
    const moment = createVadMoment({ startMs: 1000, endMs: 5500 }, 6000, -30);
    assert.equal(moment.kind, 'vad_peak');
    assert.equal(moment.startMs, 1000);
    assert.equal(moment.endMs, 5500);
    assert.equal(moment.loudnessDb, -30);
});

test('creates keyword moments', () => {
    const moment = createKeywordMoment({
        timestampMs: 3000,
        keywordsHit: ['key', 'result'],
        text: 'key result',
    });
    assert.equal(moment.kind, 'keyword_hit');
    assert.deepEqual(moment.keywordsHit, ['key', 'result']);
});

test('mergeOverlap deduplicates exact ids', () => {
    const first = { id: 'm-1', kind: 'entry', detectedAt: 1000, text: 'old' };
    const second = { id: 'm-1', kind: 'entry', detectedAt: 1000, text: 'new' };
    const merged = mergeOverlap([first], [second]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].text, 'new');
});

test('mergeOverlap merges nearby keyword hits with shared keyword', () => {
    const merged = mergeOverlap(
        [{ id: 'm-1', kind: 'keyword_hit', detectedAt: 1000, keywordsHit: ['key'] }],
        [{ id: 'm-2', kind: 'keyword_hit', detectedAt: 2000, keywordsHit: ['key', 'result'] }],
    );
    assert.equal(merged.length, 1);
    assert.deepEqual(merged[0].keywordsHit, ['key', 'result']);
});

test('mergeOverlap keeps unrelated moments', () => {
    const merged = mergeOverlap(
        [{ id: 'm-1', kind: 'keyword_hit', detectedAt: 1000, keywordsHit: ['key'] }],
        [{ id: 'm-2', kind: 'vad_peak', detectedAt: 6000 }],
    );
    assert.equal(merged.length, 2);
});
