import * as FileSystem from 'expo-file-system/legacy';

import type { AudioSegment } from '../types';

export const ROTATION_MS = 30_000;
export const LOW_DISK_THRESHOLD_MB = 100;

export function ambientDirFor(sessionId: string): string {
    if (!FileSystem.documentDirectory) {
        throw new Error('FileSystem.documentDirectory is unavailable on this platform.');
    }
    return `${FileSystem.documentDirectory}ambient/${sessionId}`;
}

export function nextSegmentUri(sessionId: string, sequenceIndex: number): string {
    return `${ambientDirFor(sessionId)}/seg-${sequenceIndex}.m4a`;
}

export async function ensureAmbientDir(sessionId: string): Promise<void> {
    const dir = ambientDirFor(sessionId);
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

export async function moveRecordingToSegment(
    fromUri: string,
    sessionId: string,
    sequenceIndex: number,
): Promise<string> {
    await ensureAmbientDir(sessionId);
    const to = nextSegmentUri(sessionId, sequenceIndex);
    await FileSystem.moveAsync({ from: fromUri, to });
    return to;
}

export async function getFreeDiskMB(): Promise<number> {
    const bytes = await FileSystem.getFreeDiskStorageAsync();
    return Math.floor(bytes / (1024 * 1024));
}

// Same algorithm as ambientRecorder.helpers.mjs; the .mjs sibling exists only
// so node --test can run this pure lookup without a TS toolchain.
export function findSegmentForOffset(
    segments: AudioSegment[],
    offsetMs: number,
): AudioSegment | null {
    let lo = 0;
    let hi = segments.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const seg = segments[mid]!;
        if (offsetMs < seg.startOffsetMs) hi = mid - 1;
        else if (offsetMs >= seg.startOffsetMs + seg.durationMs) lo = mid + 1;
        else return seg;
    }
    return null;
}
