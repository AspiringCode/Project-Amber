export function laplacianVariance(gray, width, height) {
    if (width < 3 || height < 3) return 0;
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
            const c = gray[y * width + x];
            const t = gray[(y - 1) * width + x];
            const b = gray[(y + 1) * width + x];
            const l = gray[y * width + (x - 1)];
            const r = gray[y * width + (x + 1)];
            const v = t + b + l + r - 4 * c;
            sum += v;
            sumSq += v * v;
            count += 1;
        }
    }
    if (count === 0) return 0;
    const mean = sum / count;
    return sumSq / count - mean * mean;
}

export function rgbHistogram(rgba) {
    const hist = new Array(24).fill(0);
    const binSize = 32;
    for (let i = 0; i < rgba.length; i += 4) {
        const r = Math.min(7, Math.floor(rgba[i] / binSize));
        const g = Math.min(7, Math.floor(rgba[i + 1] / binSize));
        const b = Math.min(7, Math.floor(rgba[i + 2] / binSize));
        hist[r] += 1;
        hist[8 + g] += 1;
        hist[16 + b] += 1;
    }
    return hist;
}

export function histogramChiSquared(a, b) {
    if (a.length !== b.length) throw new Error('hist length mismatch');
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
        const denom = a[i] + b[i];
        if (denom === 0) continue;
        const diff = a[i] - b[i];
        sum += (diff * diff) / denom;
    }
    return sum;
}

export function frameDifferenceEnergy(grayA, grayB) {
    if (grayA.length !== grayB.length) throw new Error('frame length mismatch');
    if (grayA.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < grayA.length; i += 1) {
        total += Math.abs(grayA[i] - grayB[i]);
    }
    return total / (grayA.length * 255);
}

export function fuseVisualScore(features, weights) {
    return features.sharpness * weights.sharpness
        + features.sceneDelta * weights.sceneDelta
        + features.motion * weights.motion
        + features.ocrTextDensity * weights.ocrTextDensity;
}

export function pickLocalMaxima(scores, minPeakDistanceFrames, threshold) {
    const peaks = [];
    for (let i = 0; i < scores.length; i += 1) {
        if (scores[i] < threshold) continue;
        const left = i > 0 ? scores[i - 1] : -Infinity;
        const right = i < scores.length - 1 ? scores[i + 1] : -Infinity;
        if (scores[i] >= left && scores[i] >= right) {
            const tooClose = peaks.some(p => Math.abs(p - i) < minPeakDistanceFrames);
            if (!tooClose) peaks.push(i);
        }
    }
    return peaks;
}

export function nearDuplicate(histA, histB, threshold) {
    const chi = histogramChiSquared(histA, histB);
    const sum = histA.reduce((a, b) => a + b, 0) + histB.reduce((a, b) => a + b, 0);
    if (sum === 0) return true;
    return (chi / sum) < threshold;
}
