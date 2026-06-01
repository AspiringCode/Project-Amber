import { Hono } from 'hono';

import { jsonError } from '../auth';
import type { AppVars, BackendConfig, Env } from '../types';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

const FALLBACK: BackendConfig = {
    models: {
        summary: 'claude-sonnet-4-6',
        scoring: 'claude-haiku-4-5',
        transcription: 'nova-2',
        frameRanking: 'claude-haiku-4-5',
    },
    features: {
        aiSummariesEnabled: true,
        preScoreMoments: true,
        continuousTranscription: true,
        visionEnabled: true,
        deepgramEnabled: true,
    },
    limits: {
        maxTokensSummary: 4000,
        rateLimitPerTokenPerHour: 60,
        maxMomentsPerScoreCall: 30,
        minMomentsForBatch: 3,
        preScoreIntervalMs: 60_000,
        maxMomentsForSummary: 8,
        draftSummaryCooldownMs: 30_000,
        draftSummaryMaxTokens: 600,
        maxAudioFileBytes: 25_000_000,
        maxVideoFileBytes: 80_000_000,
        maxVideoDurationForTranscribe: 600,
        framesPerVideoBase: 3,
        framesPerVideoSlotMinutes: 15,
        candidateFramesPerVideo: 10,
        maxFrameDimensionPx: 1024,
    },
    triggers: {
        keywords: [
            'important', 'key', 'decision', 'broken', 'result',
            'problem', 'remember', 'the main thing',
        ],
    },
    visualWeights: {
        sharpness: 0.2,
        sceneDelta: 0.3,
        motion: 0.2,
        ocrTextDensity: 0.3,
    },
    fusionWeights: {
        audio: 0.5,
        visual: 0.5,
    },
    prompts: { version: 'p4' },
};

router.get('/config', async (c) => {
    const raw = await c.env.CONFIG.get('current');
    if (!raw) {
        // KV not seeded yet — serve a sensible default so the app can boot.
        return c.json({ ...FALLBACK, prompts: { version: c.env.PROMPTS_VERSION } });
    }
    try {
        const parsed = JSON.parse(raw) as Partial<BackendConfig>;
        // Merge with FALLBACK to forgive missing fields after schema growth.
        const merged: BackendConfig = {
            models: { ...FALLBACK.models, ...(parsed.models ?? {}) },
            features: { ...FALLBACK.features, ...(parsed.features ?? {}) },
            limits: { ...FALLBACK.limits, ...(parsed.limits ?? {}) },
            triggers: { ...FALLBACK.triggers, ...(parsed.triggers ?? {}) },
            visualWeights: { ...FALLBACK.visualWeights, ...(parsed.visualWeights ?? {}) },
            fusionWeights: { ...FALLBACK.fusionWeights, ...(parsed.fusionWeights ?? {}) },
            prompts: { version: parsed.prompts?.version ?? c.env.PROMPTS_VERSION },
        };
        return c.json(merged);
    } catch {
        return jsonError(c, 500, 'CONFIG_BROKEN', 'CONFIG.current is not valid JSON.');
    }
});

export default router;
export { FALLBACK as fallbackConfig };
