import { denormalizeScoresToEntries, getSessionById, saveCandidateMoments } from '../store/storage';
import type { CandidateMoment } from '../types';

import { request } from './client';
import { fetchBackendConfig } from './health';
import { registerSession } from './sessions';
import type { ScoreMomentsRes } from './types';

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlight = new Set<string>();
const liveMoments = new Map<string, CandidateMoment[]>();

type ScoreUpdateListener = (sessionId: string) => void;
const scoreUpdateListeners = new Set<ScoreUpdateListener>();

export function subscribeToScoreUpdates(fn: ScoreUpdateListener): () => void {
    scoreUpdateListeners.add(fn);
    return () => { scoreUpdateListeners.delete(fn); };
}

function emitScoreUpdate(sessionId: string): void {
    for (const listener of scoreUpdateListeners) {
        try {
            listener(sessionId);
        } catch (err) {
            console.warn('momentScoringQueue listener failed', err);
        }
    }
}

export function getLiveCandidateMoments(sessionId: string): CandidateMoment[] {
    return liveMoments.get(sessionId) ?? [];
}

function mergeMomentLists(existing: CandidateMoment[], incoming: CandidateMoment[]): CandidateMoment[] {
    const byId = new Map<string, CandidateMoment>();
    for (const moment of existing) byId.set(moment.id, moment);
    for (const moment of incoming) byId.set(moment.id, { ...byId.get(moment.id), ...moment });
    return Array.from(byId.values()).sort((a, b) => a.detectedAt - b.detectedAt);
}

function pendingMoments(moments: CandidateMoment[] | undefined, limit: number): CandidateMoment[] {
    return (moments ?? [])
        .filter(moment => typeof moment.score !== 'number')
        .sort((a, b) => a.detectedAt - b.detectedAt)
        .slice(0, limit);
}

export async function appendCandidateMoments(sessionId: string, moments: CandidateMoment[]): Promise<void> {
    if (moments.length === 0) return;
    liveMoments.set(sessionId, mergeMomentLists(liveMoments.get(sessionId) ?? [], moments));
    await saveCandidateMoments(sessionId, moments);
    emitScoreUpdate(sessionId);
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
    const allMoments = session?.candidateMoments ?? liveMoments.get(sessionId) ?? [];
    if (!session && allMoments.length === 0) return;

    let config;
    try {
        config = await fetchBackendConfig();
    } catch {
        return;
    }

    if (!config.features.aiSummariesEnabled || !config.features.preScoreMoments) return;

    const unscored = pendingMoments(allMoments, config.limits.maxMomentsPerScoreCall);
    if (unscored.length < config.limits.minMomentsForBatch) return;

    inFlight.add(sessionId);
    try {
        const serverId = session ? await registerSession(session) : sessionId;
        const res = await request<ScoreMomentsRes>(`/v1/sessions/${serverId}/score-moments`, {
            method: 'POST',
            body: { moments: unscored },
            timeoutMs: 30000,
            retries: 0,
        });
        const scoreById = new Map(res.scores.map(score => [score.id, score]));
        const updated = allMoments.map(moment => {
            const scored = scoreById.get(moment.id);
            return scored
                ? { ...moment, score: scored.score, oneLiner: scored.oneLiner, scoredAt: Date.now() }
                : moment;
        });
        liveMoments.set(sessionId, updated);
        if (session) {
            await denormalizeScoresToEntries(sessionId, res.scores);
        }
        emitScoreUpdate(sessionId);
    } finally {
        inFlight.delete(sessionId);
    }
}
