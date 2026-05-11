const DENSITY_WINDOW_MS = 1500;
const DENSITY_THRESHOLD = 6;
const KEYWORD_PAD_MS = 800;

function makeId(prefix, index) {
    return `${prefix}-v-${index}`;
}

export function detectVideoMoments(words, keywords) {
    if (!Array.isArray(words) || words.length === 0) return [];
    const lower = (keywords || []).map(k => k.toLowerCase()).filter(Boolean);
    const moments = [];
    let momentIndex = 0;

    for (let i = 0; i < words.length; i += 1) {
        const w = (words[i].word || '').toLowerCase().replace(/[.,!?]/g, '');
        const hit = lower.find(k => w === k || w.includes(k));
        if (!hit) continue;
        const startMs = Math.max(0, words[i].startMs - KEYWORD_PAD_MS);
        const endMs = words[i].endMs + KEYWORD_PAD_MS;
        const contextStart = Math.max(0, i - 6);
        const contextEnd = Math.min(words.length, i + 7);
        const text = words.slice(contextStart, contextEnd).map(x => x.word).join(' ');
        moments.push({
            id: makeId('kw', momentIndex++),
            kind: 'keyword_hit',
            detectedAt: Date.now(),
            startMs,
            endMs,
            keywordsHit: [hit],
            text,
        });
    }

    for (let i = 0; i <= words.length - DENSITY_THRESHOLD; i += 1) {
        const start = words[i].startMs;
        const end = words[i + DENSITY_THRESHOLD - 1].endMs;
        if (end - start > DENSITY_WINDOW_MS) continue;
        const overlapsKeyword = moments.some(m =>
            m.kind === 'keyword_hit' && m.startMs <= end && m.endMs >= start,
        );
        if (overlapsKeyword) continue;
        const text = words.slice(i, i + DENSITY_THRESHOLD).map(x => x.word).join(' ');
        moments.push({
            id: makeId('vad', momentIndex++),
            kind: 'vad_peak',
            detectedAt: Date.now(),
            startMs: start,
            endMs: end,
            text,
        });
        i += DENSITY_THRESHOLD - 1;
    }

    return moments.sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
}
