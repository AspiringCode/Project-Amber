import type { CandidateMoment, SessionEntry } from '../types';
import type { KeywordHit } from './keywordSpotter';
import type { VadBurst } from './vadDetector';

const MERGE_WINDOW_MS = 2500;

export function createEntryMoment(entry: SessionEntry): CandidateMoment {
    return {
        id: `moment-entry-${entry.id}`,
        kind: 'entry',
        detectedAt: entry.timestamp,
        refEntryId: entry.id,
        text: entry.type === 'note' ? entry.text : entry.type === 'audio' ? entry.transcript : entry.label,
    };
}

export function createVadMoment(burst: VadBurst, now: number, loudnessDb?: number): CandidateMoment {
    return {
        id: `moment-vad-${Math.round(burst.startMs)}-${Math.round(burst.endMs)}`,
        kind: 'vad_peak',
        detectedAt: now,
        startMs: burst.startMs,
        endMs: burst.endMs,
        loudnessDb,
    };
}

export function createKeywordMoment(hit: KeywordHit): CandidateMoment {
    return {
        id: `moment-keyword-${hit.timestampMs}-${hit.keywordsHit.join('-')}`,
        kind: 'keyword_hit',
        detectedAt: hit.timestampMs,
        text: hit.text,
        keywordsHit: hit.keywordsHit,
    };
}

export function mergeOverlap(existing: CandidateMoment[], incoming: CandidateMoment[]): CandidateMoment[] {
    const out = [...existing];
    for (const moment of incoming) {
        const idx = out.findIndex(candidate => {
            if (candidate.id === moment.id) return true;
            if (Math.abs(candidate.detectedAt - moment.detectedAt) > MERGE_WINDOW_MS) return false;
            if (candidate.kind === 'keyword_hit' || moment.kind === 'keyword_hit') {
                const left = new Set(candidate.keywordsHit ?? []);
                const right = moment.keywordsHit ?? [];
                return right.some(keyword => left.has(keyword));
            }
            return candidate.kind === moment.kind;
        });

        if (idx >= 0) {
            out[idx] = {
                ...out[idx],
                ...moment,
                text: moment.text ?? out[idx]?.text,
                keywordsHit: [...new Set([...(out[idx]?.keywordsHit ?? []), ...(moment.keywordsHit ?? [])])],
            };
        } else {
            out.push(moment);
        }
    }
    return out.sort((a, b) => a.detectedAt - b.detectedAt);
}
