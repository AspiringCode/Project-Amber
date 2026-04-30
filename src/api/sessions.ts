import { saveSession, getSessionById } from '../store/storage';
import type { Session, Template } from '../types';

import { request } from './client';
import type { StartSessionReq, StartSessionRes } from './types';

/**
 * Register a local Session with the backend so that it gets a serverSessionId.
 * Idempotent: if the session already has a serverSessionId, returns it directly.
 * The backend's UNIQUE(owner, client_session_id) constraint also makes this
 * safe to call more than once with the same payload.
 */
export async function registerSession(
    session: Session,
    template?: Template,
): Promise<string> {
    if (session.serverSessionId) return session.serverSessionId;

    const body: StartSessionReq = {
        clientSessionId: session.id,
        projectId: session.projectId,
        title: session.title,
        startContext: session.startContext,
        templateId: template?.id,
        templateFields: template?.fields,
        startedAt: session.createdAt,
    };

    const res = await request<StartSessionRes>('/v1/sessions', {
        method: 'POST',
        body,
    });

    // Re-read in case the session has been mutated in storage during the network call.
    const fresh = (await getSessionById(session.id)) ?? session;
    const updated: Session = { ...fresh, serverSessionId: res.serverSessionId };
    await saveSession(updated);
    return res.serverSessionId;
}
