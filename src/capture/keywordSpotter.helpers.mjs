const DEBOUNCE_MS = 4000;

function escapeRegex(value) {
    return value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
}

export function createKeywordSpotter(keywords) {
    const lowercased = keywords.map(keyword => keyword.toLowerCase()).filter(Boolean);
    const pattern = lowercased.length > 0
        ? new RegExp(`\\b(${lowercased.map(escapeRegex).join('|')})\\b`, 'gi')
        : null;
    let lastHitAt = -Infinity;

    function feed(text, timestampMs, onHit) {
        if (!pattern || timestampMs - lastHitAt < DEBOUNCE_MS) return;
        const hits = new Set();
        let match;
        pattern.lastIndex = 0;
        while ((match = pattern.exec(text.toLowerCase())) !== null) {
            hits.add(match[1]);
        }
        if (hits.size === 0) return;
        lastHitAt = timestampMs;
        onHit({
            timestampMs,
            keywordsHit: Array.from(hits),
            text,
        });
    }

    function reset() {
        lastHitAt = -Infinity;
    }

    return { feed, reset };
}
