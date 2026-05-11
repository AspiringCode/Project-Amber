import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeFrameBudget, fuseAudioVisual } from '../videoFrameSelector.helpers.mjs';

test('computeFrameBudget: <=15min video -> base K frames', () => {
    const r = computeFrameBudget(120000, { framesPerVideoBase: 3, framesPerVideoSlotMinutes: 15, candidateFramesPerVideo: 10 });
    assert.equal(r.K, 3);
    assert.equal(r.candidateCount, 10);
});

test('computeFrameBudget: 20min video -> 2 slots', () => {
    const r = computeFrameBudget(20 * 60000, { framesPerVideoBase: 3, framesPerVideoSlotMinutes: 15, candidateFramesPerVideo: 10 });
    assert.equal(r.K, 6);
    assert.equal(r.candidateCount, 20);
});

test('computeFrameBudget: 45min video -> 3 slots', () => {
    const r = computeFrameBudget(45 * 60000, { framesPerVideoBase: 3, framesPerVideoSlotMinutes: 15, candidateFramesPerVideo: 10 });
    assert.equal(r.K, 9);
});

test('computeFrameBudget: 1s video -> still 1 slot minimum', () => {
    assert.equal(computeFrameBudget(1000, { framesPerVideoBase: 3, framesPerVideoSlotMinutes: 15, candidateFramesPerVideo: 10 }).K, 3);
});

test('fuseAudioVisual: candidate without audio overlap -> visual only', () => {
    assert.equal(fuseAudioVisual([{ timestampMs: 5000, score: 0.7 }], [], { audio: 0.5, visual: 0.5 })[0].score, 0.7);
});

test('fuseAudioVisual: overlap within window blends scores', () => {
    const fused = fuseAudioVisual([{ timestampMs: 5000, score: 0.6 }], [{ startMs: 4000, endMs: 5500, score: 0.8 }], { audio: 0.5, visual: 0.5 });
    assert.equal(fused[0].score, 0.7);
});

test('fuseAudioVisual: no-overlap audio moment ignored', () => {
    const fused = fuseAudioVisual([{ timestampMs: 5000, score: 0.6 }], [{ startMs: 10000, endMs: 12000, score: 0.8 }], { audio: 0.5, visual: 0.5 });
    assert.equal(fused[0].score, 0.6);
});
