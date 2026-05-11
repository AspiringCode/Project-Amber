const OVERLAP_WINDOW_MS = 1500;

export function computeFrameBudget(durationMs, limits) {
    const minutes = durationMs / 60000;
    const slots = Math.max(1, Math.ceil(minutes / limits.framesPerVideoSlotMinutes));
    return {
        slots,
        K: slots * limits.framesPerVideoBase,
        candidateCount: slots * limits.candidateFramesPerVideo,
    };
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
