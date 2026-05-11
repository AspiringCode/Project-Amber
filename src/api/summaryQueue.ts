import { getSessionById, saveAiSummary } from '../store/storage';
import type { AiSummary, Session, SessionEntry, Template } from '../types';

import { ApiError, request } from './client';
import { flushPreScore } from './momentScoringQueue';
import { registerSession } from './sessions';
import type { FinalizeEntry, FinalizeReq, SummaryRes } from './types';

export interface RequestSummaryArgs {
    session: Session;
    entries: SessionEntry[];
    template: Template;
}

interface InFlightEntry {
    promise: Promise<AiSummary>;
    abort: AbortController;
    idempotencyKey: string;
}

const inFlight = new Map<string, InFlightEntry>();

export function hasGeneratableContent(entries: SessionEntry[]): boolean {
    return entries.some(entry => {
        if (entry.type === 'note') return !!entry.text.trim();
        if (entry.type === 'audio') return !!entry.transcript?.trim();
        if (entry.type === 'photo' || entry.type === 'video') return !!entry.uri;
        return false;
    });
}

export function computeIdempotencyKey(templateId: string, entries: SessionEntry[]): string {
    const projection = entries
        .map(entry => {
            const content = entry.type === 'note'
                ? entry.text
                : entry.type === 'audio'
                    ? entry.transcript ?? ''
                    : entry.label ?? '';
            return `${entry.id}|${entry.timestamp}|${entry.type}|${content}`;
        })
        .sort()
        .join('||');

    return sha1(`${templateId}::${projection}`);
}

function sha1(input: string): string {
    const bytes: number[] = [];
    for (let i = 0; i < input.length; i += 1) {
        const code = input.charCodeAt(i);
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }

    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    bytes.push((high >>> 24) & 0xff, (high >>> 16) & 0xff, (high >>> 8) & 0xff, high & 0xff);
    bytes.push((low >>> 24) & 0xff, (low >>> 16) & 0xff, (low >>> 8) & 0xff, low & 0xff);

    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    let h4 = 0xc3d2e1f0;
    const words = new Array<number>(80);
    const rotl = (value: number, shift: number) => (value << shift) | (value >>> (32 - shift));

    for (let chunk = 0; chunk < bytes.length; chunk += 64) {
        for (let i = 0; i < 16; i += 1) {
            words[i] = ((bytes[chunk + i * 4] ?? 0) << 24)
                | ((bytes[chunk + i * 4 + 1] ?? 0) << 16)
                | ((bytes[chunk + i * 4 + 2] ?? 0) << 8)
                | (bytes[chunk + i * 4 + 3] ?? 0);
        }
        for (let i = 16; i < 80; i += 1) {
            words[i] = rotl((words[i - 3] ?? 0) ^ (words[i - 8] ?? 0) ^ (words[i - 14] ?? 0) ^ (words[i - 16] ?? 0), 1);
        }

        let a = h0;
        let b = h1;
        let c = h2;
        let d = h3;
        let e = h4;

        for (let i = 0; i < 80; i += 1) {
            const f = i < 20
                ? (b & c) | (~b & d)
                : i < 40
                    ? b ^ c ^ d
                    : i < 60
                        ? (b & c) | (b & d) | (c & d)
                        : b ^ c ^ d;
            const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
            const temp = (rotl(a, 5) + f + e + k + (words[i] ?? 0)) | 0;
            e = d;
            d = c;
            c = rotl(b, 30);
            b = a;
            a = temp;
        }

        h0 = (h0 + a) | 0;
        h1 = (h1 + b) | 0;
        h2 = (h2 + c) | 0;
        h3 = (h3 + d) | 0;
        h4 = (h4 + e) | 0;
    }

    const hex = (value: number) => (value >>> 0).toString(16).padStart(8, '0');
    return `${hex(h0)}${hex(h1)}${hex(h2)}${hex(h3)}${hex(h4)}`;
}

function toFinalizeEntry(entry: SessionEntry): FinalizeEntry {
    const base: FinalizeEntry = { id: entry.id, type: entry.type, timestamp: entry.timestamp };
    if (entry.label) base.label = entry.label;
    if (entry.type === 'note') base.text = entry.text;
    if (entry.type === 'audio') base.transcript = entry.transcript;
    return base;
}

export function isSummaryInFlight(sessionId: string): boolean {
    return inFlight.has(sessionId);
}

export function cancelSummary(sessionId: string): void {
    const entry = inFlight.get(sessionId);
    if (!entry) return;

    entry.abort.abort();
    inFlight.delete(sessionId);

    void (async () => {
        const fresh = await getSessionById(sessionId);
        if (!fresh) return;
        const cancelled: AiSummary = {
            sections: fresh.aiSummary?.sections ?? [],
            updatedAt: Date.now(),
            status: 'cancelled',
            templateId: fresh.aiSummary?.templateId,
            idempotencyKey: entry.idempotencyKey,
        };
        await saveAiSummary(sessionId, cancelled);
    })();
}

export async function enqueueSummary(args: RequestSummaryArgs): Promise<AiSummary> {
    const existing = inFlight.get(args.session.id);
    if (existing) return existing.promise;

    if (!hasGeneratableContent(args.entries)) {
        const skipped: AiSummary = {
            sections: args.session.aiSummary?.sections ?? [],
            updatedAt: Date.now(),
            status: 'idle',
            templateId: args.template.id,
            errorMessage: 'No text content to summarize.',
        };
        await saveAiSummary(args.session.id, skipped);
        return skipped;
    }

    const abort = new AbortController();
    const idempotencyKey = computeIdempotencyKey(args.template.id, args.entries);

    const promise = (async (): Promise<AiSummary> => {
        const startedAt = Date.now();
        const previousSections = args.session.aiSummary?.sections ?? [];

        await saveAiSummary(args.session.id, {
            sections: previousSections,
            updatedAt: startedAt,
            status: 'registering',
            templateId: args.template.id,
            idempotencyKey,
            attemptStartedAt: startedAt,
        });

        const serverId = await registerSession(args.session, args.template);
        try { await flushPreScore(args.session.id); } catch { /* best-effort pre-score before final summary */ }

        await saveAiSummary(args.session.id, {
            sections: previousSections,
            updatedAt: Date.now(),
            status: 'generating',
            templateId: args.template.id,
            idempotencyKey,
            attemptStartedAt: startedAt,
        });

        const fresh = await getSessionById(args.session.id);
        const scored = (fresh?.candidateMoments ?? []).filter(moment => typeof moment.score === 'number');
        const body: FinalizeReq = {
            entries: args.entries.map(toFinalizeEntry),
            startContext: args.session.startContext,
            templateId: args.template.id,
            templateFields: args.template.fields,
            idempotencyKey,
            scoredMoments: scored.length > 0 ? scored : fresh?.candidateMoments,
        };

        let response: SummaryRes;
        try {
            response = await request<SummaryRes>(`/v1/sessions/${serverId}/summarize`, {
                method: 'POST',
                body,
                timeoutMs: 60000,
                retries: 0,
                signal: abort.signal,
            });
        } catch (error) {
            if (abort.signal.aborted) throw error;

            const failed: AiSummary = {
                sections: previousSections,
                updatedAt: Date.now(),
                status: 'error',
                templateId: args.template.id,
                idempotencyKey,
                attemptStartedAt: startedAt,
                errorCode: error instanceof ApiError ? error.code : 'NETWORK',
                errorMessage: error instanceof Error ? error.message : 'Unknown error',
            };
            await saveAiSummary(args.session.id, failed);
            throw error;
        }

        await saveAiSummary(args.session.id, {
            sections: response.sections,
            updatedAt: response.updatedAt || Date.now(),
            status: 'persisting',
            templateId: args.template.id,
            idempotencyKey,
            attemptStartedAt: startedAt,
            inputTokens: response.tokenUsage.input,
            outputTokens: response.tokenUsage.output,
            highlights: response.highlights,
        });

        const summary: AiSummary = {
            sections: response.sections,
            updatedAt: response.updatedAt || Date.now(),
            status: response.status,
            templateId: args.template.id,
            idempotencyKey,
            inputTokens: response.tokenUsage.input,
            outputTokens: response.tokenUsage.output,
            errorCode: response.errorCode,
            errorMessage: response.errorMessage,
            highlights: response.highlights,
        };
        await saveAiSummary(args.session.id, summary);
        return summary;
    })();

    inFlight.set(args.session.id, { promise, abort, idempotencyKey });
    promise.finally(() => {
        const current = inFlight.get(args.session.id);
        if (current?.promise === promise) inFlight.delete(args.session.id);
    });

    return promise;
}
