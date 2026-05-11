import { Hono } from 'hono';

import { AnthropicError, scoreMoments } from '../anthropic';
import { jsonError } from '../auth';
import { getSessionById, recordTokenUsage } from '../db';
import type { AppVars, BackendConfig, CandidateMoment, Env, ScoreMomentsReq, ScoreMomentsRes } from '../types';
import { fallbackConfig } from './config';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

async function loadConfig(env: Env): Promise<BackendConfig> {
    const raw = await env.CONFIG.get('current');
    if (!raw) return { ...fallbackConfig, prompts: { version: env.PROMPTS_VERSION } };
    try {
        const parsed = JSON.parse(raw) as Partial<BackendConfig>;
        return {
            models: { ...fallbackConfig.models, ...(parsed.models ?? {}) },
            features: { ...fallbackConfig.features, ...(parsed.features ?? {}) },
            limits: { ...fallbackConfig.limits, ...(parsed.limits ?? {}) },
            triggers: { ...fallbackConfig.triggers, ...(parsed.triggers ?? {}) },
            visualWeights: { ...fallbackConfig.visualWeights, ...(parsed.visualWeights ?? {}) },
            fusionWeights: { ...fallbackConfig.fusionWeights, ...(parsed.fusionWeights ?? {}) },
            prompts: { version: parsed.prompts?.version ?? env.PROMPTS_VERSION },
        };
    } catch {
        return { ...fallbackConfig, prompts: { version: env.PROMPTS_VERSION } };
    }
}

function isCandidateMoment(value: unknown): value is CandidateMoment {
    if (!value || typeof value !== 'object') return false;
    const moment = value as CandidateMoment;
    if (typeof moment.id !== 'string' || !moment.id.trim()) return false;
    if (moment.kind !== 'entry' && moment.kind !== 'vad_peak' && moment.kind !== 'keyword_hit') return false;
    if (typeof moment.detectedAt !== 'number' || !Number.isFinite(moment.detectedAt)) return false;
    if (moment.text !== undefined && typeof moment.text !== 'string') return false;
    if (moment.keywordsHit !== undefined && (!Array.isArray(moment.keywordsHit) || !moment.keywordsHit.every(k => typeof k === 'string'))) return false;
    if (moment.loudnessDb !== undefined && typeof moment.loudnessDb !== 'number') return false;
    return true;
}

function isScoreMomentsReq(value: unknown): value is ScoreMomentsReq {
    if (!value || typeof value !== 'object') return false;
    const moments = (value as { moments?: unknown }).moments;
    return Array.isArray(moments) && moments.length > 0 && moments.every(isCandidateMoment);
}

router.post('/sessions/:id/score-moments', async (c) => {
    const owner = c.get('owner');
    const id = c.req.param('id');
    const session = await getSessionById(c.env, id, owner);
    if (!session && !id.startsWith('draft-')) {
        return jsonError(c, 400, 'NO_SESSION', 'Session not found.');
    }

    let body: unknown;
    try { body = await c.req.json(); } catch { return jsonError(c, 400, 'BAD_JSON', 'Invalid JSON body.'); }
    if (!isScoreMomentsReq(body)) return jsonError(c, 400, 'BAD_PAYLOAD', 'Missing valid moments array.');

    const config = await loadConfig(c.env);
    if (!config.features.aiSummariesEnabled || !config.features.preScoreMoments) {
        return jsonError(c, 403, 'AI_DISABLED', 'Moment scoring is disabled by backend config.');
    }
    if (!c.env.ANTHROPIC_API_KEY) {
        return jsonError(c, 500, 'NO_API_KEY', 'ANTHROPIC_API_KEY is not configured.');
    }

    try {
        const result = await scoreMoments(c.env.ANTHROPIC_API_KEY, config, body.moments);
        await recordTokenUsage(c.env, owner, result.model, result.inputTokens, result.outputTokens);
        const res: ScoreMomentsRes = { scores: result.scores };
        return c.json(res);
    } catch (e) {
        const code = e instanceof AnthropicError ? e.code : 'INTERNAL';
        const message = e instanceof Error ? e.message : 'Unknown error';
        const httpStatus: 400 | 401 | 429 | 500 =
            e instanceof AnthropicError && (e.status === 400 || e.status === 401 || e.status === 429)
                ? e.status
                : 500;
        return jsonError(c, httpStatus, code, message, e instanceof AnthropicError ? e.retryable : true);
    }
});

export default router;
