export interface VisualFeatures {
    sharpness: number;
    sceneDelta: number;
    motion: number;
    ocrTextDensity: number;
}

export interface VisualWeights {
    sharpness: number;
    sceneDelta: number;
    motion: number;
    ocrTextDensity: number;
}

export function laplacianVariance(gray: Uint8Array, width: number, height: number): number {
    if (width < 3 || height < 3) return 0;
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
            const c = gray[y * width + x] ?? 0;
            const t = gray[(y - 1) * width + x] ?? 0;
            const b = gray[(y + 1) * width + x] ?? 0;
            const l = gray[y * width + (x - 1)] ?? 0;
            const r = gray[y * width + (x + 1)] ?? 0;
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

export function rgbHistogram(rgba: Uint8Array): number[] {
    const hist = new Array<number>(24).fill(0);
    const binSize = 32;
    for (let i = 0; i < rgba.length; i += 4) {
        const r = Math.min(7, Math.floor((rgba[i] ?? 0) / binSize));
        const g = Math.min(7, Math.floor((rgba[i + 1] ?? 0) / binSize));
        const b = Math.min(7, Math.floor((rgba[i + 2] ?? 0) / binSize));
        hist[r] = (hist[r] ?? 0) + 1;
        hist[8 + g] = (hist[8 + g] ?? 0) + 1;
        hist[16 + b] = (hist[16 + b] ?? 0) + 1;
    }
    return hist;
}

export function histogramChiSquared(a: number[], b: number[]): number {
    if (a.length !== b.length) throw new Error('hist length mismatch');
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
        const denom = (a[i] ?? 0) + (b[i] ?? 0);
        if (denom === 0) continue;
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        sum += (diff * diff) / denom;
    }
    return sum;
}

export function frameDifferenceEnergy(grayA: Uint8Array, grayB: Uint8Array): number {
    if (grayA.length !== grayB.length) throw new Error('frame length mismatch');
    if (grayA.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < grayA.length; i += 1) {
        total += Math.abs((grayA[i] ?? 0) - (grayB[i] ?? 0));
    }
    return total / (grayA.length * 255);
}

export function fuseVisualScore(features: VisualFeatures, weights: VisualWeights): number {
    return features.sharpness * weights.sharpness
        + features.sceneDelta * weights.sceneDelta
        + features.motion * weights.motion
        + features.ocrTextDensity * weights.ocrTextDensity;
}

export function pickLocalMaxima(scores: number[], minPeakDistanceFrames: number, threshold: number): number[] {
    const peaks: number[] = [];
    for (let i = 0; i < scores.length; i += 1) {
        if ((scores[i] ?? 0) < threshold) continue;
        const left = i > 0 ? (scores[i - 1] ?? -Infinity) : -Infinity;
        const right = i < scores.length - 1 ? (scores[i + 1] ?? -Infinity) : -Infinity;
        if ((scores[i] ?? 0) >= left && (scores[i] ?? 0) >= right) {
            const tooClose = peaks.some(peak => Math.abs(peak - i) < minPeakDistanceFrames);
            if (!tooClose) peaks.push(i);
        }
    }
    return peaks;
}

export function nearDuplicate(histA: number[], histB: number[], threshold: number): boolean {
    const chi = histogramChiSquared(histA, histB);
    const sum = histA.reduce((a, b) => a + b, 0) + histB.reduce((a, b) => a + b, 0);
    if (sum === 0) return true;
    return (chi / sum) < threshold;
}
