import type { Env, FinalizeReq, StartSessionReq, SummaryStatus } from './types';

// --- helpers --------------------------------------------------------------

export function ulid(): string {
    // Lightweight ULID-ish id: time-prefixed, sortable. Workers Crypto random.
    const time = Date.now().toString(36).padStart(9, '0');
    const buf = new Uint8Array(10);
    crypto.getRandomValues(buf);
    let rand = '';
    for (let i = 0; i < buf.length; i++) rand += buf[i]!.toString(36).padStart(2, '0');
    return `${time}${rand}`.slice(0, 26).toUpperCase();
}

export function utcDay(now = Date.now()): string {
    return new Date(now).toISOString().slice(0, 10);
}

// --- sessions -------------------------------------------------------------

export interface SessionRow {
    id: string;
    client_session_id: string;
    owner: string;
    project_id: string;
    title: string;
    start_context: string | null;
    template_id: string | null;
    template_fields_json: string | null;
    started_at: number;
    finalized_at: number | null;
}

export async function upsertSession(
    env: Env,
    owner: string,
    body: StartSessionReq,
): Promise<SessionRow> {
    const existing = await env.DB
        .prepare('SELECT * FROM sessions WHERE owner = ? AND client_session_id = ?')
        .bind(owner, body.clientSessionId)
        .first<SessionRow>();
    if (existing) return existing;

    const id = ulid();
    const templateFieldsJson = body.templateFields ? JSON.stringify(body.templateFields) : null;
    await env.DB
        .prepare(`INSERT INTO sessions
            (id, client_session_id, owner, project_id, title, start_context, template_id, template_fields_json, started_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(
            id,
            body.clientSessionId,
            owner,
            body.projectId,
            body.title,
            body.startContext ?? null,
            body.templateId ?? null,
            templateFieldsJson,
            body.startedAt,
        )
        .run();

    const row = await env.DB
        .prepare('SELECT * FROM sessions WHERE id = ?')
        .bind(id)
        .first<SessionRow>();
    if (!row) throw new Error('Failed to read back session after insert.');
    return row;
}

export async function getSessionById(env: Env, id: string, owner: string): Promise<SessionRow | null> {
    return await env.DB
        .prepare('SELECT * FROM sessions WHERE id = ? AND owner = ?')
        .bind(id, owner)
        .first<SessionRow>();
}

export async function markSessionFinalized(env: Env, id: string, at: number): Promise<void> {
    await env.DB.prepare('UPDATE sessions SET finalized_at = ? WHERE id = ?').bind(at, id).run();
}

// --- summaries ------------------------------------------------------------

export interface SummaryRow {
    session_id: string;
    status: SummaryStatus;
    sections_json: string;
    updated_at: number;
    input_tokens: number;
    output_tokens: number;
}

export async function getSummaryRow(env: Env, sessionId: string): Promise<SummaryRow | null> {
    return await env.DB
        .prepare('SELECT * FROM summaries WHERE session_id = ?')
        .bind(sessionId)
        .first<SummaryRow>();
}

export async function upsertSummary(
    env: Env,
    sessionId: string,
    status: SummaryStatus,
    sections: { title: string; lines: string[] }[],
    inputTokens: number,
    outputTokens: number,
): Promise<SummaryRow> {
    const updatedAt = Date.now();
    await env.DB
        .prepare(`INSERT INTO summaries (session_id, status, sections_json, updated_at, input_tokens, output_tokens)
                  VALUES (?, ?, ?, ?, ?, ?)
                  ON CONFLICT(session_id) DO UPDATE SET
                    status = excluded.status,
                    sections_json = excluded.sections_json,
                    updated_at = excluded.updated_at,
                    input_tokens = summaries.input_tokens + excluded.input_tokens,
                    output_tokens = summaries.output_tokens + excluded.output_tokens`)
        .bind(sessionId, status, JSON.stringify(sections), updatedAt, inputTokens, outputTokens)
        .run();
    const row = await getSummaryRow(env, sessionId);
    if (!row) throw new Error('Failed to read back summary after upsert.');
    return row;
}

// --- token usage ----------------------------------------------------------

export async function recordTokenUsage(
    env: Env,
    owner: string,
    model: string,
    inputTokens: number,
    outputTokens: number,
): Promise<void> {
    const now = Date.now();
    await env.DB
        .prepare(`INSERT INTO token_usage (owner, day, model, input_tokens, output_tokens, created_at)
                  VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(owner, utcDay(now), model, inputTokens, outputTokens, now)
        .run();
}

export async function getTodaysTokenTotal(env: Env, owner: string): Promise<number> {
    const day = utcDay();
    const row = await env.DB
        .prepare(`SELECT COALESCE(SUM(input_tokens + output_tokens), 0) AS total
                  FROM token_usage WHERE owner = ? AND day = ?`)
        .bind(owner, day)
        .first<{ total: number }>();
    return row?.total ?? 0;
}

// --- request body helpers (kept here so route files stay small) -----------

export function isFinalizeReq(value: unknown): value is FinalizeReq {
    if (!value || typeof value !== 'object') return false;
    const v = value as Partial<FinalizeReq>;
    return Array.isArray(v.entries)
        && typeof v.templateId === 'string'
        && Array.isArray(v.templateFields);
}

export function isStartSessionReq(value: unknown): value is StartSessionReq {
    if (!value || typeof value !== 'object') return false;
    const v = value as Partial<StartSessionReq>;
    return typeof v.clientSessionId === 'string'
        && typeof v.projectId === 'string'
        && typeof v.title === 'string'
        && typeof v.startedAt === 'number';
}
