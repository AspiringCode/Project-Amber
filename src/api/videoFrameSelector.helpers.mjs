const OVERLAP_WINDOW_MS = 1500;
export const MIN_VIDEO_COVERAGE_FRAMES = 14;
export const MAX_VIDEO_COVERAGE_FRAMES = 20;
export const VIDEO_COVERAGE_INTERVAL_MS = 30000;

export function computeFrameBudget(durationMs, limits) {
    const minutes = durationMs / 60000;
    const slots = Math.max(1, Math.ceil(minutes / limits.framesPerVideoSlotMinutes));
    return {
        slots,
        K: slots * limits.framesPerVideoBase,
        candidateCount: slots * limits.candidateFramesPerVideo,
    };
}

export function computeCoverageFrameTimes(durationMs) {
    const safeDurationMs = Math.max(1000, Math.floor(durationMs || 0));
    const scaledCount = Math.ceil(safeDurationMs / VIDEO_COVERAGE_INTERVAL_MS);
    const frameCount = Math.max(
        MIN_VIDEO_COVERAGE_FRAMES,
        Math.min(MAX_VIDEO_COVERAGE_FRAMES, scaledCount),
    );
    const maxTimestampMs = Math.max(0, safeDurationMs - 250);
    const seen = new Set();
    const timestamps = [];
    for (let i = 0; i < frameCount; i += 1) {
        const midpoint = ((i + 0.5) * safeDurationMs) / frameCount;
        const timestampMs = Math.min(maxTimestampMs, Math.max(0, Math.round(midpoint)));
        if (!seen.has(timestampMs)) {
            seen.add(timestampMs);
            timestamps.push(timestampMs);
        }
    }
    return timestamps;
}

export function fuseAudioVisual(visualCandidates, audioMoments, fusionWeights) {
    return visualCandidates.map(v => {
        const overlap = audioMoments.find(m =>
            (m.startMs ?? 0) <= v.timestampMs + OVERLAP_WINDOW_MS
            && (m.endMs ?? 0) >= v.timestampMs - OVERLAP_WINDOW_MS,
        );
        if (!overlap) return v;
        const audioScore = typeof overlap.score === 'number' ? overlap.score : 0;
        return { ...v, score: fusionWeights.visual * v.score + fusionWeights.audio * audioScore };
    });
}
