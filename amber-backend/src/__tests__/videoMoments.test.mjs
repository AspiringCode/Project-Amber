import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectVideoMoments } from '../videoMoments.helpers.mjs';

test('keyword hit produces a moment with surrounding context', () => {
    const words = [
        { word: 'the', startMs: 0, endMs: 200 },
        { word: 'bolt', startMs: 200, endMs: 500 },
        { word: 'is', startMs: 500, endMs: 700 },
        { word: 'broken', startMs: 700, endMs: 1100 },
        { word: 'and', startMs: 1100, endMs: 1300 },
        { word: 'misaligned', startMs: 1300, endMs: 2000 },
    ];
    const moments = detectVideoMoments(words, ['broken', 'important']);
    assert.equal(moments.length, 1);
    assert.equal(moments[0].kind, 'keyword_hit');
    assert.deepEqual(moments[0].keywordsHit, ['broken']);
    assert.ok(moments[0].text.includes('broken'));
    assert.ok(moments[0].startMs <= 700);
    assert.ok(moments[0].endMs >= 1100);
});

test('density burst - many words in a short window', () => {
    const words = Array.from({ length: 8 }, (_, i) => ({
        word: `w${i}`, startMs: i * 180, endMs: i * 180 + 150,
    }));
    const moments = detectVideoMoments(words, []);
    const bursts = moments.filter(m => m.kind === 'vad_peak');
    assert.ok(bursts.length >= 1, 'expected at least one density burst');
});

test('keyword and density burst at same time deduplicate', () => {
    const words = [
        { word: 'important', startMs: 0, endMs: 400 },
        { word: 'thing', startMs: 400, endMs: 700 },
        { word: 'happened', startMs: 700, endMs: 1100 },
        { word: 'just', startMs: 1100, endMs: 1300 },
        { word: 'now', startMs: 1300, endMs: 1500 },
        { word: 'really', startMs: 1500, endMs: 1800 },
    ];
    const moments = detectVideoMoments(words, ['important']);
    const overlapping = moments.filter(m => m.startMs < 1500 && m.endMs > 0);
    assert.ok(overlapping.length <= 2);
});

test('empty word list produces no moments', () => {
    assert.deepEqual(detectVideoMoments([], ['key']), []);
});
