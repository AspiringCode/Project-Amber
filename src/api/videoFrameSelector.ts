import type { CandidateMoment } from './types';
import type { VisualCandidate } from '../capture/videoAnalyzer';

const OVERLAP_WINDOW_MS = 1500;

export interface FrameBudget {
    slots: number;
    K: number;
    candidateCount: number;
}

export interface FrameBudgetLimits {
    framesPerVideoBase: number;
    framesPerVideoSlotMinutes: number;
    candidateFramesPerVideo: number;
}

export interface FusionWeights {
    audio: number;
    visual: number;
}

export function computeFrameBudget(durationMs: number, limits: FrameBudgetLimits): FrameBudget {
    const minutes = durationMs / 60000;
    const slots = Math.max(1, Math.ceil(minutes / limits.framesPerVideoSlotMinutes));
    return {
        slots,
        K: slots * limits.framesPerVideoBase,
        candidateCount: slots * limits.candidateFramesPerVideo,
    };
}

export function fuseAudioVisual(
    visualCandidates: VisualCandidate[],
    audioMoments: CandidateMoment[],
    fusionWeights: FusionWeights,
): VisualCandidate[] {
    return visualCandidates.map(candidate => {
        const overlap = audioMoments.find(moment =>
            (moment.startMs ?? 0) <= candidate.timestampMs + OVERLAP_WINDOW_MS
            && (moment.endMs ?? 0) >= candidate.timestampMs - OVERLAP_WINDOW_MS,
        );
        if (!overlap) return candidate;
        const audioScore = typeof overlap.score === 'number' ? overlap.score : 0;
        return {
            ...candidate,
            score: fusionWeights.visual * candidate.score + fusionWeights.audio * audioScore,
        };
    });
}
