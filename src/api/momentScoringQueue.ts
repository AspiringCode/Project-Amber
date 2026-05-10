import { denormalizeScoresToEntries, getSessionById, saveCandidateMoments } from '../store/storage';
import type { CandidateMoment } from '../types';

import { request } from './client';
import { fetchBackendConfig } from './health';
import { registerSession } from './sessions';
import type { ScoreMomentsRes } from './types';

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlight = new Set<string>();

function pendingMoments(moments: CandidateMoment[] | undefined, limit: number): CandidateMoment[] {
    return (moments ?? [])
        .filter(moment => typeof moment.score !== 'number')
        .sort((a, b) => a.detectedAt - b.detectedAt)
        .slice(0, limit);
}

export async function appendCandidateMoments(sessionId: string, moments: CandidateMoment[]): Promise<void> {
    if (moments.length === 0) return;
    await saveCandidateMoments(sessionId, moments);
}

export function schedulePreScore(sessionId: string): void {
    if (timers.has(sessionId)) return;

    void (async () => {
        let intervalMs = 60_000;
        try {
            const config = await fetchBackendConfig();
            intervalMs = config.limits.preScoreIntervalMs;
        } catch {
            // Use the local default when backend config is not reachable yet.
        }

        const timer = setTimeout(() => {
            timers.delete(sessionId);
            void flushPreScore(sessionId).finally(() => schedulePreScore(sessionId));
        }, intervalMs);
        timers.set(sessionId, timer);
    })();
}

export function stopPreScore(sessionId: string): void {
    const timer = timers.get(sessionId);
    if (timer) clearTimeout(timer);
    timers.delete(sessionId);
}

export async function flushPreScore(sessionId: string): Promise<void> {
    if (inFlight.has(sessionId)) return;

    const session = await getSessionById(sessionId);
    if (!session) return;

    let config;
    try {
        config = await fetchBackendConfig();
    } catch {
        return;
    }

    if (!config.features.aiSummariesEnabled || !config.features.preScoreMoments) return;

    const unscored = pendingMoments(session.candidateMoments, config.limits.maxMomentsPerScoreCall);
    if (unscored.length < config.limits.minMomentsForBatch) return;

    inFlight.add(sessionId);
    try {
        const serverId = await registerSession(session);
        const res = await request<ScoreMomentsRes>(`/v1/sessions/${serverId}/score-moments`, {
            method: 'POST',
            body: { moments: unscored },
            timeoutMs: 30000,
            retries: 0,
        });
        await denormalizeScoresToEntries(sessionId, res.scores);
    } finally {
        inFlight.delete(sessionId);
    }
}
