import { Hono } from 'hono';

import { AnthropicError, generateDraftSummary, scoreMoments } from '../anthropic';
import { jsonError } from '../auth';
import { getSessionById, recordTokenUsage } from '../db';
import { fallbackConfig } from './config';
import type {
    AppVars,
    BackendConfig,
    CandidateMoment,
    DraftSummaryReq,
    DraftSummaryRes,
    Env,
} from '../types';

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

function isDraftSummaryReq(value: unknown): value is DraftSummaryReq {
    if (!value || typeof value !== 'object') return false;
    const req = value as Partial<DraftSummaryReq>;
    if (!Array.isArray(req.entries)) return false;
    if (req.runningTranscript !== undefined && typeof req.runningTranscript !== 'string') return false;
    if (req.startContext !== undefined && typeof req.startContext !== 'string') return false;
    return true;
}

router.post('/sessions/:id/draft-summary', async (c) => {
    const owner = c.get('owner');
    const id = c.req.param('id');
    const session = await getSessionById(c.env, id, owner);
    if (!session && !id.startsWith('draft-')) {
        return jsonError(c, 400, 'NO_SESSION', 'Session not found.');
    }

    let body: unknown;
    try { body = await c.req.json(); } catch { return jsonError(c, 400, 'BAD_JSON', 'Invalid JSON body.'); }
    if (!isDraftSummaryReq(body)) {
        return jsonError(c, 400, 'BAD_PAYLOAD', 'entries[] is required.');
    }

    const config = await loadConfig(c.env);
    if (!config.features.aiSummariesEnabled) {
        return jsonError(c, 403, 'AI_DISABLED', 'AI summaries are disabled by backend config.');
    }
    if (!c.env.ANTHROPIC_API_KEY) {
        return jsonError(c, 500, 'NO_API_KEY', 'ANTHROPIC_API_KEY is not configured.');
    }

    const cooldownKey = `session:${id}:lastAt`;
    const cooldownMs = config.limits.draftSummaryCooldownMs;
    const lastAtRaw = await c.env.DRAFTS.get(cooldownKey);
    const lastAt = lastAtRaw ? Number(lastAtRaw) : 0;
    const elapsed = Date.now() - lastAt;
    if (lastAt > 0 && elapsed < cooldownMs) {
        const remaining = cooldownMs - elapsed;
        return c.json({
            error: {
                code: 'COOLDOWN',
                message: `Please wait ${Math.ceil(remaining / 1000)}s before another draft.`,
                retryable: true,
                cooldownRemainingMs: remaining,
            },
        }, 429);
    }

    const incoming = body.scoredMoments ?? [];
    const unscored = incoming.filter(moment => typeof moment.score !== 'number');
    let scoringInputTokens = 0;
    let scoringOutputTokens = 0;
    let scoringModel = config.models.scoring;
    let scoredAll: CandidateMoment[] = incoming;

    if (unscored.length > 0 && config.features.preScoreMoments) {
        const scoreResult = await scoreMoments(c.env.ANTHROPIC_API_KEY, config, unscored);
        scoringInputTokens = scoreResult.inputTokens;
        scoringOutputTokens = scoreResult.outputTokens;
        scoringModel = scoreResult.model;
        const byId = new Map(scoreResult.scores.map(score => [score.id, score]));
        scoredAll = incoming.map(moment => {
            const score = byId.get(moment.id);
            return score
                ? { ...moment, score: score.score, oneLiner: score.oneLiner, scoredAt: Date.now() }
                : moment;
        });
    }

    try {
        const result = await generateDraftSummary(c.env.ANTHROPIC_API_KEY, config, {
            entries: body.entries,
            scoredMoments: scoredAll,
            runningTranscript: body.runningTranscript,
            startContext: body.startContext,
        });

        await recordTokenUsage(c.env, owner, result.model, result.inputTokens, result.outputTokens);
        if (scoringInputTokens || scoringOutputTokens) {
            await recordTokenUsage(c.env, owner, scoringModel, scoringInputTokens, scoringOutputTokens);
        }
        await c.env.DRAFTS.put(cooldownKey, String(Date.now()), { expirationTtl: 300 });

        const res: DraftSummaryRes = {
            prose: result.prose,
            updatedAt: Date.now(),
            tokenUsage: {
                input: result.inputTokens + scoringInputTokens,
                output: result.outputTokens + scoringOutputTokens,
            },
        };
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
