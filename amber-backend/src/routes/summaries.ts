import { Hono } from 'hono';

import { AnthropicError, generateSummary } from '../anthropic';
import { jsonError } from '../auth';
import {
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
            status: 'pending',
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

    const config = await loadConfig(c.env);
    if (!config.features.aiSummariesEnabled) {
        return jsonError(c, 403, 'AI_DISABLED', 'AI summaries are disabled by backend config.');
    }
    if (!c.env.ANTHROPIC_API_KEY) {
        return jsonError(c, 500, 'NO_API_KEY', 'ANTHROPIC_API_KEY is not configured.');
    }

    // Mark pending early so the GET endpoint reflects in-flight work.
    await upsertSummary(c.env, id, 'pending', [], 0, 0);

    try {
        const { sections, inputTokens, outputTokens, model } = await generateSummary(
            c.env.ANTHROPIC_API_KEY,
            config,
            body,
        );
        const row = await upsertSummary(c.env, id, 'final', sections, inputTokens, outputTokens);
        await recordTokenUsage(c.env, owner, model, inputTokens, outputTokens);
        await markSessionFinalized(c.env, id, Date.now());
        const res: SummaryRes = {
            status: row.status,
            updatedAt: row.updated_at,
            sections,
            tokenUsage: { input: row.input_tokens, output: row.output_tokens },
        };
        return c.json(res);
    } catch (e) {
        // Roll the row back to pending=>nothing-useful so client sees the error
        // but we keep token-accounting honest if any happened.
        const tokens = e instanceof AnthropicError
            ? { input: 0, output: 0 } // tokens already not recorded since we threw
            : { input: 0, output: 0 };
        await upsertSummary(c.env, id, 'pending', [], tokens.input, tokens.output);
        if (e instanceof AnthropicError) {
            return jsonError(c, (e.status >= 400 && e.status < 600 ? e.status : 502) as 400 | 401 | 429 | 500, e.code, e.message, e.retryable);
        }
        throw e;
    }
});

export default router;
