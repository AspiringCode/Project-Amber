import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { decode as decodeJpeg } from 'jpeg-js';

import {
    frameDifferenceEnergy,
    fuseVisualScore,
    histogramChiSquared,
    laplacianVariance,
    nearDuplicate,
    pickLocalMaxima,
    rgbHistogram,
    type VisualWeights,
} from './imageHeuristics';

interface SampledFrame {
    timestampMs: number;
    fullUri: string;
    width: number;
    height: number;
    gray: Uint8Array;
    histogram: number[];
    ocrText: string;
    ocrTextDensity: number;
}

export interface VisualCandidate {
    timestampMs: number;
    score: number;
    sharpness: number;
    sceneDelta: number;
    motion: number;
    ocrText: string;
    thumbnailUri: string;
}

export interface AnalyzeVideoOptions {
    weights: VisualWeights;
    candidateLimit: number;
    dedupChiSquaredThreshold: number;
}

const SAMPLE_INTERVAL_MS = 1000;
const DOWNSCALE_WIDTH = 96;
const MAX_SAMPLES_PER_VIDEO = 8;

let TextRecognition: { recognize: (uri: string) => Promise<{ text?: string }> } | null = null;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    TextRecognition = require('@react-native-ml-kit/text-recognition').default;
} catch {
    TextRecognition = null;
}

function rgbaToGray(rgba: Uint8Array): Uint8Array {
    const out = new Uint8Array(Math.floor(rgba.length / 4));
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) {
        out[j] = Math.round(0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0));
    }
    return out;
}

async function readBase64Bytes(uri: string): Promise<Uint8Array> {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const binary = globalThis.atob
        ? globalThis.atob(base64)
        : Buffer.from(base64, 'base64').toString('binary');
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
}

async function sampleFrame(videoUri: string, timestampMs: number): Promise<SampledFrame | null> {
    try {
        const thumb = await VideoThumbnails.getThumbnailAsync(videoUri, { time: timestampMs, quality: 0.7 });
        const small = await ImageManipulator.manipulateAsync(
            thumb.uri,
            [{ resize: { width: DOWNSCALE_WIDTH } }],
            { format: ImageManipulator.SaveFormat.JPEG, compress: 0.7 },
        );
        const decoded = decodeJpeg(await readBase64Bytes(small.uri), { useTArray: true });
        const rgba = decoded.data;
        const gray = rgbaToGray(rgba);
        const histogram = rgbHistogram(rgba);

        let ocrText = '';
        if (TextRecognition) {
            try {
                const result = await TextRecognition.recognize(thumb.uri);
                ocrText = (result?.text ?? '').trim();
            } catch {
                ocrText = '';
            }
        }

        return {
            timestampMs,
            fullUri: thumb.uri,
            width: decoded.width,
            height: decoded.height,
            gray,
            histogram,
            ocrText,
            ocrTextDensity: Math.min(1, ocrText.length / 200),
        };
    } catch {
        return null;
    }
}

export async function analyzeVideo(
    videoUri: string,
    durationMs: number,
    options: AnalyzeVideoOptions,
): Promise<VisualCandidate[]> {
    // Cap samples aggressively because each sample triggers native thumbnail,
    // image manipulation, JPEG decode, and optional OCR work on a phone.
    // Spread timestamps evenly across the full duration instead of always at 1s intervals.
    const maxSamples = Math.max(2, Math.min(options.candidateLimit, MAX_SAMPLES_PER_VIDEO));
    const naiveSampleCount = Math.max(2, Math.floor(durationMs / SAMPLE_INTERVAL_MS));
    const sampleCount = Math.min(naiveSampleCount, maxSamples);
    const intervalMs = durationMs / sampleCount;
    const frames: SampledFrame[] = [];
    for (let i = 0; i < sampleCount; i += 1) {
        const sampled = await sampleFrame(videoUri, Math.round(i * intervalMs));
        if (sampled) frames.push(sampled);
    }
    if (frames.length === 0) return [];

    const scores: number[] = [];
    const candidates: VisualCandidate[] = [];
    for (let i = 0; i < frames.length; i += 1) {
        const frame = frames[i]!;
        const prev = i > 0 ? frames[i - 1] : null;
        const sharpness = Math.min(1, laplacianVariance(frame.gray, frame.width, frame.height) / 1000);
        const sceneDelta = prev ? Math.min(1, histogramChiSquared(frame.histogram, prev.histogram) / 1000) : 0;
        const motion = prev ? Math.min(1, frameDifferenceEnergy(frame.gray, prev.gray)) : 0;
        const score = fuseVisualScore(
            { sharpness, sceneDelta, motion, ocrTextDensity: frame.ocrTextDensity },
            options.weights,
        );
        scores.push(score);
        candidates.push({
            timestampMs: frame.timestampMs,
            score,
            sharpness,
            sceneDelta,
            motion,
            ocrText: frame.ocrText,
            thumbnailUri: frame.fullUri,
        });
    }

    const peakIndices = pickLocalMaxima(scores, 2, 0.05);
    const refined = peakIndices.map(idx => {
        let bestIdx = idx;
        for (let i = Math.max(0, idx - 1); i <= Math.min(frames.length - 1, idx + 1); i += 1) {
            if ((candidates[i]?.sharpness ?? 0) > (candidates[bestIdx]?.sharpness ?? 0)) bestIdx = i;
        }
        return bestIdx;
    });

    const kept: number[] = [];
    for (const idx of refined) {
        const duplicate = kept.find(existing => nearDuplicate(
            frames[existing]!.histogram,
            frames[idx]!.histogram,
            options.dedupChiSquaredThreshold,
        ));
        if (duplicate === undefined) kept.push(idx);
        else if ((scores[idx] ?? 0) > (scores[duplicate] ?? 0)) kept[kept.indexOf(duplicate)] = idx;
    }

    kept.sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
    return kept.slice(0, options.candidateLimit).map(idx => candidates[idx]!).filter(Boolean);
}
