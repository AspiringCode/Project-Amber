import { Hono } from 'hono';

import { jsonError } from '../auth';
import type { AppVars, BackendConfig, Env } from '../types';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

const FALLBACK: BackendConfig = {
    models: { summary: 'claude-sonnet-4-6', scoring: 'claude-haiku-4-5' },
    features: {
        aiSummariesEnabled: true,
        preScoreMoments: true,
        continuousTranscription: true,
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
    },
    triggers: {
        keywords: [
            'important', 'key', 'decision', 'broken', 'result',
            'problem', 'remember', 'the main thing',
        ],
    },
    prompts: { version: 'p3' },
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
            prompts: { version: parsed.prompts?.version ?? c.env.PROMPTS_VERSION },
        };
        return c.json(merged);
    } catch {
        return jsonError(c, 500, 'CONFIG_BROKEN', 'CONFIG.current is not valid JSON.');
    }
});

export default router;
export { FALLBACK as fallbackConfig };
