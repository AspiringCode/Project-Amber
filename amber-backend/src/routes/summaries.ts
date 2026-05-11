import { Hono } from 'hono';

import { AnthropicError, generateSummary, isAllStubs, scoreMoments } from '../anthropic';
import { jsonError } from '../auth';
import {
    getFinalSummaryByIdempotencyKey,
    getSessionById,
    getSummaryRow,
    isFinalizeReq,
    markSessionFinalized,
    recordTokenUsage,
    upsertSummary,
} from '../db';
import { fallbackConfig } from './config';
import type { AppVars, BackendConfig, Env, SummaryRes } from '../types';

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

router.get('/sessions/:id/summary', async (c) => {
    const owner = c.get('owner');
    const id = c.req.param('id');
    const session = await getSessionById(c.env, id, owner);
    if (!session) return jsonError(c, 400, 'NO_SESSION', 'Session not found.');
    const row = await getSummaryRow(c.env, id);
    if (!row) {
        const empty: SummaryRes = {
            status: 'idle',
            updatedAt: 0,
            sections: [],
            tokenUsage: { input: 0, output: 0 },
        };
        return c.json(empty);
    }
    let sections: { title: string; lines: string[] }[] = [];
    try { sections = JSON.parse(row.sections_json); } catch { /* ignore */ }
    const res: SummaryRes = {
        status: row.status,
        updatedAt: row.updated_at,
        sections,
        tokenUsage: { input: row.input_tokens, output: row.output_tokens },
        errorCode: row.error_code ?? undefined,
        errorMessage: row.error_message ?? undefined,
    };
    return c.json(res);
});

router.post('/sessions/:id/summarize', async (c) => {
    const owner = c.get('owner');
    const id = c.req.param('id');
    const session = await getSessionById(c.env, id, owner);
    if (!session) return jsonError(c, 400, 'NO_SESSION', 'Session not found.');

    let body: unknown;
    try { body = await c.req.json(); } catch { return jsonError(c, 400, 'BAD_JSON', 'Invalid JSON body.'); }
    if (!isFinalizeReq(body)) return jsonError(c, 400, 'BAD_PAYLOAD', 'Missing required summarize fields.');

    const idempotencyKey = body.idempotencyKey;

    const cached = await getFinalSummaryByIdempotencyKey(c.env, id, idempotencyKey);
    if (cached) {
        let sections: { title: string; lines: string[] }[] = [];
        try { sections = JSON.parse(cached.sections_json); } catch { /* ignore */ }
        const cachedRes: SummaryRes = {
            status: 'final',
            updatedAt: cached.updated_at,
            sections,
            tokenUsage: { input: cached.input_tokens, output: cached.output_tokens },
            cached: true,
        };
        return c.json(cachedRes);
    }

    const config = await loadConfig(c.env);
    if (!config.features.aiSummariesEnabled) {
        return jsonError(c, 403, 'AI_DISABLED', 'AI summaries are disabled by backend config.');
    }
    if (!c.env.ANTHROPIC_API_KEY) {
        return jsonError(c, 500, 'NO_API_KEY', 'ANTHROPIC_API_KEY is not configured.');
    }

    await upsertSummary(c.env, {
        sessionId: id,
        status: 'generating',
        sections: [],
        inputTokens: 0,
        outputTokens: 0,
        idempotencyKey,
        errorCode: null,
        errorMessage: null,
    });

    if (c.req.header('X-Amber-Force-Fail') === '1') {
        const fakeErr = new AnthropicError('Forced failure for smoke test.', {
            code: 'FORCED_FAIL',
            status: 502,
            retryable: false,
        });
        await upsertSummary(c.env, {
            sessionId: id,
            status: 'error',
            sections: [],
            inputTokens: 0,
            outputTokens: 0,
            idempotencyKey,
            errorCode: fakeErr.code,
            errorMessage: fakeErr.message,
        });
        return jsonError(c, 502, fakeErr.code, fakeErr.message, false);
    }

    try {
        const incoming = body.scoredMoments ?? [];
        const unscored = incoming
            .filter(moment => typeof moment.score !== 'number')
            .slice(0, config.limits.maxMomentsForSummary);
        let scoringInputTokens = 0;
        let scoringOutputTokens = 0;
        let scoringModel = config.models.scoring;
        let scoredAll = incoming;

        if (unscored.length > 0 && config.features.preScoreMoments) {
            const scoreResult = await scoreMoments(c.env.ANTHROPIC_API_KEY, config, unscored);
            scoringInputTokens = scoreResult.inputTokens;
            scoringOutputTokens = scoreResult.outputTokens;
            scoringModel = scoreResult.model;
            const scoresById = new Map(scoreResult.scores.map(score => [score.id, score]));
            scoredAll = incoming.map(moment => {
                const scored = scoresById.get(moment.id);
                return scored
                    ? { ...moment, score: scored.score, oneLiner: scored.oneLiner, scoredAt: Date.now() }
                    : moment;
            });
        }

        const reqWithMoments = { ...body, scoredMoments: scoredAll };
        const { sections, highlights, inputTokens, outputTokens, model } = await generateSummary(
            c.env.ANTHROPIC_API_KEY,
            config,
            reqWithMoments,
        );
        // If every section came back as the stub line, the run was unhelpful.
        // Persist the result so the user sees it once, but DO NOT bind the
        // idempotency key — that way a follow-up Generate hits Anthropic again
        // instead of returning the stub forever from cache.
        const stubsOnly = isAllStubs(sections);
        const row = await upsertSummary(c.env, {
            sessionId: id,
            status: 'final',
            sections,
            inputTokens: inputTokens + scoringInputTokens,
            outputTokens: outputTokens + scoringOutputTokens,
            idempotencyKey: stubsOnly ? null : idempotencyKey,
            errorCode: null,
            errorMessage: null,
        });
        await recordTokenUsage(c.env, owner, model, inputTokens, outputTokens);
        if (scoringInputTokens || scoringOutputTokens) {
            await recordTokenUsage(c.env, owner, scoringModel, scoringInputTokens, scoringOutputTokens);
        }
        if (!stubsOnly) {
            await markSessionFinalized(c.env, id, Date.now());
        }
        const res: SummaryRes = {
            status: 'final',
            updatedAt: row.updated_at,
            sections,
            tokenUsage: { input: row.input_tokens, output: row.output_tokens },
            highlights,
        };
        return c.json(res);
    } catch (e) {
        const code = e instanceof AnthropicError ? e.code : 'INTERNAL';
        const message = e instanceof Error ? e.message : 'Unknown error';
        const httpStatus: 400 | 401 | 429 | 500 =
            e instanceof AnthropicError && (e.status === 400 || e.status === 401 || e.status === 429)
                ? e.status
                : 500;
        await upsertSummary(c.env, {
            sessionId: id,
            status: 'error',
            sections: [],
            inputTokens: 0,
            outputTokens: 0,
            idempotencyKey,
            errorCode: code,
            errorMessage: message,
        });
        return jsonError(c, httpStatus, code, message, e instanceof AnthropicError ? e.retryable : true);
    }
});

export default router;
