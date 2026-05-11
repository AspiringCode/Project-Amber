import type { CandidateMoment } from './types';

interface Word {
    word: string;
    startMs: number;
    endMs: number;
}

const DENSITY_WINDOW_MS = 1500;
const DENSITY_THRESHOLD = 6;
const KEYWORD_PAD_MS = 800;

function makeId(prefix: string, index: number): string {
    return `${prefix}-v-${index}`;
}

export function detectVideoMoments(words: Word[], keywords: string[]): CandidateMoment[] {
    if (!Array.isArray(words) || words.length === 0) return [];
    const lower = (keywords || []).map(keyword => keyword.toLowerCase()).filter(Boolean);
    const moments: CandidateMoment[] = [];
    let momentIndex = 0;

    for (let i = 0; i < words.length; i += 1) {
        const word = words[i]!;
        const normalized = (word.word || '').toLowerCase().replace(/[.,!?]/g, '');
        const hit = lower.find(keyword => normalized === keyword || normalized.includes(keyword));
        if (!hit) continue;
        const startMs = Math.max(0, word.startMs - KEYWORD_PAD_MS);
        const endMs = word.endMs + KEYWORD_PAD_MS;
        const contextStart = Math.max(0, i - 6);
        const contextEnd = Math.min(words.length, i + 7);
        const text = words.slice(contextStart, contextEnd).map(item => item.word).join(' ');
        moments.push({
            id: makeId('kw', momentIndex),
            kind: 'keyword_hit',
            detectedAt: Date.now(),
            startMs,
            endMs,
            keywordsHit: [hit],
            text,
        });
        momentIndex += 1;
    }

    for (let i = 0; i <= words.length - DENSITY_THRESHOLD; i += 1) {
        const start = words[i]!.startMs;
        const end = words[i + DENSITY_THRESHOLD - 1]!.endMs;
        if (end - start > DENSITY_WINDOW_MS) continue;
        const overlapsKeyword = moments.some(moment =>
            moment.kind === 'keyword_hit' && (moment.startMs ?? 0) <= end && (moment.endMs ?? 0) >= start,
        );
        if (overlapsKeyword) continue;
        const text = words.slice(i, i + DENSITY_THRESHOLD).map(item => item.word).join(' ');
        moments.push({
            id: makeId('vad', momentIndex),
            kind: 'vad_peak',
            detectedAt: Date.now(),
            startMs: start,
            endMs: end,
            text,
        });
        momentIndex += 1;
        i += DENSITY_THRESHOLD - 1;
    }

    return moments.sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
}
