import type { Context, Next } from 'hono';

import { getTodaysTokenTotal } from './db';
import type { AppVars, Env, TokenRecord } from './types';

export type HonoCtx = Context<{ Bindings: Env; Variables: AppVars }>;

export function jsonError(c: HonoCtx, status: 400 | 401 | 403 | 429 | 500 | 502, code: string, message: string, retryable = false) {
    return c.json({ error: { code, message, retryable } }, status);
}

export async function bearerAuth(c: HonoCtx, next: Next) {
    const auth = c.req.header('Authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : '';
    if (!token) {
        return jsonError(c, 401, 'AUTH_MISSING', 'Missing bearer token.');
    }

    const raw = await c.env.TOKENS.get(token);
    if (!raw) {
        return jsonError(c, 401, 'AUTH_INVALID', 'Token not recognized.');
    }

    let record: TokenRecord;
    try {
        record = JSON.parse(raw) as TokenRecord;
    } catch {
        return jsonError(c, 500, 'AUTH_RECORD_BROKEN', 'Token record is corrupt.');
    }

    if (!record.owner) {
        return jsonError(c, 500, 'AUTH_RECORD_INVALID', 'Token record is missing owner.');
    }

    // Per-owner daily token budget. Cheap precheck: read today's running total
    // BEFORE the request runs. If we are already at or over budget, reject.
    if (record.dailyTokenBudget > 0) {
        const used = await getTodaysTokenTotal(c.env, record.owner);
        if (used >= record.dailyTokenBudget) {
            return jsonError(
                c,
                429,
                'BUDGET_EXCEEDED',
                `Daily token budget of ${record.dailyTokenBudget} reached. Try again tomorrow.`,
                false,
            );
        }
    }

    c.set('owner', record.owner);
    c.set('tokenRecord', record);
    await next();
}
