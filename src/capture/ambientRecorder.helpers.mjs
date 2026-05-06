export function findSegmentForOffset(segments, offsetMs) {
    let lo = 0;
    let hi = segments.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const seg = segments[mid];
        if (offsetMs < seg.startOffsetMs) hi = mid - 1;
        else if (offsetMs >= seg.startOffsetMs + seg.durationMs) lo = mid + 1;
        else return seg;
    }
    return null;
}
