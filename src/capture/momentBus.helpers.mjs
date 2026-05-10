const MERGE_WINDOW_MS = 2500;

export function createEntryMoment(entry) {
    return {
        id: `moment-entry-${entry.id}`,
        kind: 'entry',
        detectedAt: entry.timestamp,
        refEntryId: entry.id,
        text: entry.text ?? entry.transcript ?? entry.label,
    };
}

export function createVadMoment(burst, now, loudnessDb) {
    return {
        id: `moment-vad-${Math.round(burst.startMs)}-${Math.round(burst.endMs)}`,
        kind: 'vad_peak',
        detectedAt: now,
        startMs: burst.startMs,
        endMs: burst.endMs,
        loudnessDb,
    };
}

export function createKeywordMoment(hit) {
    return {
        id: `moment-keyword-${hit.timestampMs}-${hit.keywordsHit.join('-')}`,
        kind: 'keyword_hit',
        detectedAt: hit.timestampMs,
        text: hit.text,
        keywordsHit: hit.keywordsHit,
    };
}

export function mergeOverlap(existing, incoming, windowMs = MERGE_WINDOW_MS) {
    const out = [...existing];
    for (const moment of incoming) {
        const idx = out.findIndex(candidate => {
            if (candidate.id === moment.id) return true;
            if (Math.abs(candidate.detectedAt - moment.detectedAt) > windowMs) return false;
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
                text: moment.text ?? out[idx].text,
                keywordsHit: [...new Set([...(out[idx].keywordsHit ?? []), ...(moment.keywordsHit ?? [])])],
            };
        } else {
            out.push(moment);
        }
    }
    return out.sort((a, b) => a.detectedAt - b.detectedAt);
}
