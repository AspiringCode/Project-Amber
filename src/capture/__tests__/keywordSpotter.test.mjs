import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKeywordSpotter } from '../keywordSpotter.helpers.mjs';

test('detects single keyword', () => {
    const sp = createKeywordSpotter(['important', 'key']);
    const hits = [];
    sp.feed('this was an IMPORTANT decision', 1000, h => hits.push(h));
    assert.equal(hits.length, 1);
    assert.deepEqual(hits[0].keywordsHit, ['important']);
});

test('detects multiple keywords in one snippet', () => {
    const sp = createKeywordSpotter(['important', 'key', 'broken']);
    const hits = [];
    sp.feed('the key thing is that the joint broke', 5000, h => hits.push(h));
    assert.equal(hits.length, 1);
    assert.ok(hits[0].keywordsHit.includes('key'));
});

test('does not refire on the same window when text repeats', () => {
    const sp = createKeywordSpotter(['important']);
    const hits = [];
    sp.feed('something important', 1000, h => hits.push(h));
    sp.feed('important', 1500, h => hits.push(h));
    assert.equal(hits.length, 1, 'second hit within debounce window should suppress');
});

test('refires after debounce window passes', () => {
    const sp = createKeywordSpotter(['important']);
    const hits = [];
    sp.feed('important moment', 1000, h => hits.push(h));
    sp.feed('also important', 6000, h => hits.push(h));
    assert.equal(hits.length, 2);
});

test('multi-word keyword phrase matches', () => {
    const sp = createKeywordSpotter(['the main thing']);
    const hits = [];
    sp.feed('so the main thing here is performance', 1000, h => hits.push(h));
    assert.equal(hits.length, 1);
});
