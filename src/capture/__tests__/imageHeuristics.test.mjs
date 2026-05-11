import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    laplacianVariance,
    histogramChiSquared,
    frameDifferenceEnergy,
    rgbHistogram,
    fuseVisualScore,
    pickLocalMaxima,
    nearDuplicate,
} from '../imageHeuristics.helpers.mjs';

function uniformGray(w, h, value) {
    return new Uint8Array(w * h).fill(value);
}

function checkerGray(w, h) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        out[y * w + x] = ((x + y) % 2 === 0) ? 0 : 255;
    }
    return out;
}

test('laplacianVariance: uniform image has near-zero variance', () => {
    assert.ok(laplacianVariance(uniformGray(8, 8, 128), 8, 8) < 1);
});

test('laplacianVariance: checkerboard has high variance', () => {
    assert.ok(laplacianVariance(checkerGray(8, 8), 8, 8) > 100);
});

test('rgbHistogram: produces 24 bins', () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255]);
    const hist = rgbHistogram(rgba);
    assert.equal(hist.length, 24);
    assert.equal(hist[7], 2);
});

test('histogramChiSquared: identical histograms -> 0', () => {
    const a = [1, 2, 3, 4];
    assert.equal(histogramChiSquared(a, [...a]), 0);
});

test('histogramChiSquared: disjoint histograms -> positive', () => {
    assert.ok(histogramChiSquared([10, 0, 0, 0], [0, 0, 0, 10]) > 0);
});

test('frameDifferenceEnergy: same frames -> 0', () => {
    assert.equal(frameDifferenceEnergy(new Uint8Array([10, 20]), new Uint8Array([10, 20])), 0);
});

test('frameDifferenceEnergy: opposite frames -> max', () => {
    assert.ok(frameDifferenceEnergy(new Uint8Array([0, 0]), new Uint8Array([255, 255])) > 0.9);
});

test('fuseVisualScore: weighted combination', () => {
    assert.equal(fuseVisualScore(
        { sharpness: 1, sceneDelta: 0, motion: 0, ocrTextDensity: 0 },
        { sharpness: 0.5, sceneDelta: 0.5, motion: 0, ocrTextDensity: 0 },
    ), 0.5);
});

test('pickLocalMaxima: returns indices of peaks above threshold', () => {
    assert.deepEqual(pickLocalMaxima([0.1, 0.3, 0.9, 0.2, 0.4, 0.7, 0.5], 1, 0.3), [2, 5]);
});

test('pickLocalMaxima: respects minPeakDistanceFrames', () => {
    assert.deepEqual(pickLocalMaxima([0, 0.9, 0.8, 0, 0], 3, 0.1), [1]);
});

test('nearDuplicate: similar histograms -> true', () => {
    assert.equal(nearDuplicate([10, 10, 10, 10], [11, 10, 9, 10], 0.1), true);
});

test('nearDuplicate: dissimilar histograms -> false', () => {
    assert.equal(nearDuplicate([10, 0, 0, 0], [0, 0, 0, 10], 0.1), false);
});
