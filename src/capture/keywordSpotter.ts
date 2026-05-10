export interface KeywordHit {
    timestampMs: number;
    keywordsHit: string[];
    text: string;
}

export interface KeywordSpotter {
    feed(text: string, timestampMs: number, onHit: (hit: KeywordHit) => void): void;
    reset(): void;
}

const DEBOUNCE_MS = 4000;

function escapeRegex(value: string): string {
    return value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
}

export function createKeywordSpotter(keywords: string[]): KeywordSpotter {
    const lowercased = keywords.map(keyword => keyword.toLowerCase()).filter(Boolean);
    const pattern = lowercased.length > 0
        ? new RegExp(`\\b(${lowercased.map(escapeRegex).join('|')})\\b`, 'gi')
        : null;
    let lastHitAt = -Infinity;

    function feed(text: string, timestampMs: number, onHit: (hit: KeywordHit) => void): void {
        if (!pattern || timestampMs - lastHitAt < DEBOUNCE_MS) return;
        const hits = new Set<string>();
        let match: RegExpExecArray | null;
        pattern.lastIndex = 0;
        while ((match = pattern.exec(text.toLowerCase())) !== null) {
            hits.add(match[1] ?? '');
        }
        if (hits.size === 0) return;
        lastHitAt = timestampMs;
        onHit({
            timestampMs,
            keywordsHit: Array.from(hits).filter(Boolean),
            text,
        });
    }

    function reset(): void {
        lastHitAt = -Infinity;
    }

    return { feed, reset };
}
