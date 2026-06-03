import { BackendNotConfiguredError, resolveAuth } from './config';
import type { ApiErrorBody } from './types';

export class ApiError extends Error {
    code: string;
    status: number;
    retryable: boolean;
    constructor(status: number, body: ApiErrorBody | null, fallback: string) {
        super(body?.error?.message ?? fallback);
        this.name = 'ApiError';
        this.status = status;
        this.code = body?.error?.code ?? `HTTP_${status}`;
        this.retryable = body?.error?.retryable ?? (status >= 500 || status === 429);
    }
}

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean; // default true
    timeoutMs?: number;    // default 30000
    retries?: number;      // default 1 retry on retryable errors
    signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const {
        method = 'GET',
        body,
        requireAuth = true,
        timeoutMs = 30000,
        retries = 1,
    } = opts;

    const { url, token } = await resolveAuth();
    if (!url) {
        throw new BackendNotConfiguredError('Backend URL is not set. Add EXPO_PUBLIC_AMBER_BACKEND_URL.');
    }
    if (requireAuth && !token) {
        throw new BackendNotConfiguredError('No backend token. Paste one into Settings.');
    }

    const fullUrl = `${url}${path.startsWith('/') ? path : `/${path}`}`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    let lastError: unknown;
    const attempts = retries + 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
        const controller = new AbortController();
        const onExternalAbort = () => controller.abort();
        if (opts.signal) {
            if (opts.signal.aborted) controller.abort();
            else opts.signal.addEventListener('abort', onExternalAbort);
        }
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(fullUrl, {
                method,
                headers,
                body: body !== undefined ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });
            if (res.ok) {
                if (res.status === 204) return undefined as unknown as T;
                return (await res.json()) as T;
            }
            let errBody: ApiErrorBody | null = null;
            try { errBody = (await res.json()) as ApiErrorBody; } catch { /* ignore */ }
            const apiErr = new ApiError(res.status, errBody, `Request failed (${res.status}).`);
            // Retry only on retryable errors and only if attempts remain.
            if (apiErr.retryable && attempt < attempts - 1) {
                lastError = apiErr;
                await sleep(400 * (attempt + 1) + Math.random() * 200);
                continue;
            }
            throw apiErr;
        } catch (err) {
            // Network/abort errors — retry if attempts remain.
            if (err instanceof ApiError) throw err;
            lastError = err;
            if (attempt < attempts - 1) {
                await sleep(400 * (attempt + 1) + Math.random() * 200);
                continue;
            }
            const message = err instanceof Error ? err.message : 'unknown network error';
            throw new Error(`Could not reach backend at ${url}: ${message}`);
        } finally {
            clearTimeout(timer);
            if (opts.signal) opts.signal.removeEventListener('abort', onExternalAbort);
        }
    }
    throw lastError instanceof Error ? lastError : new Error('Request failed.');
}
