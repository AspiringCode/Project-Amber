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
    const id = ulid();
    const templateFieldsJson = body.templateFields ? JSON.stringify(body.templateFields) : null;
    await env.DB
        .prepare(`INSERT INTO sessions
            (id, client_session_id, owner, project_id, title, start_context, template_id, template_fields_json, started_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(owner, client_session_id) DO UPDATE SET
                project_id = excluded.project_id,
                title = excluded.title,
                start_context = COALESCE(excluded.start_context, sessions.start_context),
                template_id = COALESCE(excluded.template_id, sessions.template_id),
                template_fields_json = COALESCE(excluded.template_fields_json, sessions.template_fields_json)`)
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
        .prepare('SELECT * FROM sessions WHERE owner = ? AND client_session_id = ?')
        .bind(owner, body.clientSessionId)
        .first<SessionRow>();
    if (!row) throw new Error('Failed to read back session after upsert.');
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
    idempotency_key: string | null;
    error_code: string | null;
    error_message: string | null;
}

export async function getSummaryRow(env: Env, sessionId: string): Promise<SummaryRow | null> {
    return await env.DB
        .prepare('SELECT * FROM summaries WHERE session_id = ?')
        .bind(sessionId)
        .first<SummaryRow>();
}

export async function getFinalSummaryByIdempotencyKey(
    env: Env,
    sessionId: string,
    idempotencyKey: string,
): Promise<SummaryRow | null> {
    return await env.DB
        .prepare(`SELECT * FROM summaries
                  WHERE session_id = ? AND idempotency_key = ? AND status = 'final'`)
        .bind(sessionId, idempotencyKey)
        .first<SummaryRow>();
}

export interface UpsertSummaryArgs {
    sessionId: string;
    status: SummaryStatus;
    sections: { title: string; lines: string[] }[];
    inputTokens: number;
    outputTokens: number;
    idempotencyKey?: string | null;
    errorCode?: string | null;
    errorMessage?: string | null;
}

export async function upsertSummary(env: Env, args: UpsertSummaryArgs): Promise<SummaryRow> {
    const updatedAt = Date.now();
    await env.DB
        .prepare(`INSERT INTO summaries
                  (session_id, status, sections_json, updated_at, input_tokens, output_tokens, idempotency_key, error_code, error_message)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(session_id) DO UPDATE SET
                    status = excluded.status,
                    sections_json = excluded.sections_json,
                    updated_at = excluded.updated_at,
                    input_tokens = summaries.input_tokens + excluded.input_tokens,
                    output_tokens = summaries.output_tokens + excluded.output_tokens,
                    idempotency_key = excluded.idempotency_key,
                    error_code = excluded.error_code,
                    error_message = excluded.error_message`)
        .bind(
            args.sessionId,
            args.status,
            JSON.stringify(args.sections),
            updatedAt,
            args.inputTokens,
            args.outputTokens,
            args.idempotencyKey ?? null,
            args.errorCode ?? null,
            args.errorMessage ?? null,
        )
        .run();
    const row = await getSummaryRow(env, args.sessionId);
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

const ENTRY_TYPES = new Set(['photo', 'video', 'audio', 'note']);
const FIELD_TYPES = new Set(['text', 'multiline']);

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}

export function isFinalizeReq(value: unknown): value is FinalizeReq {
    if (!value || typeof value !== 'object') return false;
    const v = value as Partial<FinalizeReq>;
    if (!Array.isArray(v.entries)
        || !isNonEmptyString(v.templateId)
        || !Array.isArray(v.templateFields)
        || !isNonEmptyString(v.idempotencyKey)) {
        return false;
    }

    const entriesValid = v.entries.every(entry => {
        if (!entry || typeof entry !== 'object') return false;
        const e = entry as unknown as Record<string, unknown>;
        if (!isNonEmptyString(e.id) || !ENTRY_TYPES.has(String(e.type)) || typeof e.timestamp !== 'number') {
            return false;
        }
        if (e.type === 'note' && typeof e.text !== 'string') return false;
        if (e.type === 'audio' && e.transcript !== undefined && typeof e.transcript !== 'string') return false;
        if (e.label !== undefined && typeof e.label !== 'string') return false;
        return true;
    });

    const fieldsValid = v.templateFields.every(field => {
        if (!field || typeof field !== 'object') return false;
        const f = field as unknown as Record<string, unknown>;
        return isNonEmptyString(f.id)
            && isNonEmptyString(f.label)
            && FIELD_TYPES.has(String(f.type));
    });

    const audioTranscriptsValid = v.audioTranscripts === undefined || (
        Array.isArray(v.audioTranscripts)
        && v.audioTranscripts.every(item => {
            if (!item || typeof item !== 'object') return false;
            const t = item as unknown as Record<string, unknown>;
            return isNonEmptyString(t.entryId) && typeof t.transcript === 'string';
        })
    );

    const videoTranscriptsValid = v.videoTranscripts === undefined || (
        Array.isArray(v.videoTranscripts)
        && v.videoTranscripts.every(item => {
            if (!item || typeof item !== 'object') return false;
            const t = item as unknown as Record<string, unknown>;
            return isNonEmptyString(t.entryId)
                && typeof t.transcript === 'string'
                && (t.durationMs === undefined || typeof t.durationMs === 'number');
        })
    );

    return entriesValid && fieldsValid && audioTranscriptsValid && videoTranscriptsValid;
}

export function isStartSessionReq(value: unknown): value is StartSessionReq {
    if (!value || typeof value !== 'object') return false;
    const v = value as Partial<StartSessionReq>;
    return isNonEmptyString(v.clientSessionId)
        && isNonEmptyString(v.projectId)
        && isNonEmptyString(v.title)
        && typeof v.startedAt === 'number';
}
