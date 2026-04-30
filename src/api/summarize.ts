import { saveAiSummary } from '../store/storage';
import type { AiSummary, Session, SessionEntry, Template } from '../types';

import { request } from './client';
import { registerSession } from './sessions';
import type { FinalizeEntry, FinalizeReq, SummaryRes } from './types';

function toFinalizeEntry(e: SessionEntry): FinalizeEntry {
    const base: FinalizeEntry = { id: e.id, type: e.type, timestamp: e.timestamp };
    if (e.label) base.label = e.label;
    if (e.type === 'note') base.text = e.text;
    if (e.type === 'audio') base.transcript = e.transcript;
    return base;
}

export interface RequestSummaryArgs {
    session: Session;
    entries: SessionEntry[];
    template: Template;
}

/**
 * Request an AI summary for a session. Persists the result locally via
 * saveAiSummary and returns the resulting AiSummary so the caller can
 * update React state immediately.
 *
 * Throws ApiError or BackendNotConfiguredError on failure. Callers should
 * handle by displaying a banner and falling back to the placeholder render.
 */
export async function requestSummary({ session, entries, template }: RequestSummaryArgs): Promise<AiSummary> {
    // Make sure the session exists on the backend (idempotent).
    const serverId = await registerSession(session, template);

    const body: FinalizeReq = {
        entries: entries.map(toFinalizeEntry),
        startContext: session.startContext,
        templateId: template.id,
        templateFields: template.fields,
    };

    // Optimistic local state: mark pending so the UI can show a spinner.
    const pending: AiSummary = {
        sections: session.aiSummary?.sections ?? [],
        updatedAt: Date.now(),
        status: 'pending',
        templateId: template.id,
    };
    await saveAiSummary(session.id, pending);

    try {
        const res = await request<SummaryRes>(`/v1/sessions/${serverId}/summarize`, {
            method: 'POST',
            body,
            timeoutMs: 60000,
            retries: 0,
        });
        const summary: AiSummary = {
            sections: res.sections,
            updatedAt: res.updatedAt,
            status: res.status,
            templateId: template.id,
            inputTokens: res.tokenUsage.input,
            outputTokens: res.tokenUsage.output,
        };
        await saveAiSummary(session.id, summary);
        return summary;
    } catch (error) {
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        const failed: AiSummary = {
            sections: session.aiSummary?.sections ?? [],
            updatedAt: Date.now(),
            status: 'pending',
            templateId: template.id,
            errorMessage: errMsg,
        };
        await saveAiSummary(session.id, failed);
        throw error;
    }
}
