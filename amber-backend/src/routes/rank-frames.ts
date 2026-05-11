import { Hono } from 'hono';

import { AnthropicError, rankFrames } from '../anthropic';
import { jsonError } from '../auth';
import { recordTokenUsage } from '../db';
import { fallbackConfig } from './config';
import type { AppVars, BackendConfig, Env, RankFramesReq, RankFramesRes } from '../types';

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

router.post('/rank-frames', async (c) => {
    const owner = c.get('owner');
    const config = await loadConfig(c.env);
    if (!config.features.visionEnabled) {
        return jsonError(c, 403, 'VISION_DISABLED', 'Vision is disabled by config.');
    }
    if (!c.env.ANTHROPIC_API_KEY) {
        return jsonError(c, 500, 'NO_API_KEY', 'ANTHROPIC_API_KEY is not configured.');
    }

    let body: RankFramesReq;
    try { body = await c.req.json(); } catch { return jsonError(c, 400, 'BAD_JSON', 'Invalid JSON body.'); }
    if (!Array.isArray(body.frames) || body.frames.length === 0) {
        return jsonError(c, 400, 'NO_FRAMES', 'frames array is required.');
    }

    try {
        const result = await rankFrames(c.env.ANTHROPIC_API_KEY, config, body.frames);
        await recordTokenUsage(c.env, owner, result.model, result.inputTokens, result.outputTokens);
        const res: RankFramesRes = {
            rankings: result.rankings,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
        };
        return c.json(res);
    } catch (error) {
        const code = error instanceof AnthropicError ? error.code : 'INTERNAL';
        const message = error instanceof Error ? error.message : 'Unknown error';
        const status: 400 | 401 | 429 | 500 =
            error instanceof AnthropicError && (error.status === 400 || error.status === 401 || error.status === 429)
                ? error.status
                : 500;
        return jsonError(c, status, code, message, error instanceof AnthropicError ? error.retryable : true);
    }
});

export default router;
