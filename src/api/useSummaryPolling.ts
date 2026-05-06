import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { getSessionById, saveAiSummary } from '../store/storage';
import type { AiSummary, AiSummaryStatus, Session } from '../types';

import { request } from './client';
import type { SummaryRes } from './types';

const RUNNING: ReadonlySet<AiSummaryStatus> = new Set([
    'registering',
    'generating',
    'persisting',
    'pending',
]);

const POLL_INTERVAL_MS = 4000;
const MAX_POLL_WINDOW_MS = 120000;

export interface UseSummaryPollingResult {
    lastSyncedAt: number | null;
}

export function useSummaryPolling(
    session: Session | null,
    enabled: boolean,
    onUpdate?: (session: Session) => void,
): UseSummaryPollingResult {
    const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
    const isMountedRef = useRef(true);
    const appStateRef = useRef<AppStateStatus>(AppState.currentState);

    useEffect(() => {
        isMountedRef.current = true;
        const sub = AppState.addEventListener('change', next => {
            appStateRef.current = next;
        });

        return () => {
            isMountedRef.current = false;
            sub.remove();
        };
    }, []);

    useEffect(() => {
        if (!enabled || !session?.serverSessionId) return;

        const status = session.aiSummary?.status;
        if (!status || !RUNNING.has(status)) return;

        const startedAt = session.aiSummary?.attemptStartedAt ?? Date.now();
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        async function tick() {
            if (cancelled || !isMountedRef.current || !session?.serverSessionId) return;

            if (appStateRef.current !== 'active') {
                timer = setTimeout(tick, POLL_INTERVAL_MS);
                return;
            }

            if (Date.now() - startedAt > MAX_POLL_WINDOW_MS) {
                const fresh = await getSessionById(session.id);
                if (fresh) {
                    const errored: AiSummary = {
                        sections: fresh.aiSummary?.sections ?? [],
                        updatedAt: Date.now(),
                        status: 'error',
                        templateId: fresh.aiSummary?.templateId,
                        idempotencyKey: fresh.aiSummary?.idempotencyKey,
                        attemptStartedAt: fresh.aiSummary?.attemptStartedAt,
                        errorCode: 'POLL_TIMEOUT',
                        errorMessage: 'Summary took longer than 2 minutes; stopped waiting.',
                    };
                    await saveAiSummary(session.id, errored);
                    onUpdate?.({ ...fresh, aiSummary: errored });
                }
                return;
            }

            try {
                const response = await request<SummaryRes>(`/v1/sessions/${session.serverSessionId}/summary`, {
                    timeoutMs: 8000,
                    retries: 0,
                });
                if (cancelled || !isMountedRef.current) return;

                setLastSyncedAt(Date.now());
                const fresh = await getSessionById(session.id);
                if (!fresh) return;

                if (response.status === 'idle' && fresh.aiSummary?.status && RUNNING.has(fresh.aiSummary.status)) {
                    timer = setTimeout(tick, POLL_INTERVAL_MS);
                    return;
                }

                const reconciled: AiSummary = {
                    sections: response.sections.length ? response.sections : (fresh.aiSummary?.sections ?? []),
                    updatedAt: response.updatedAt || Date.now(),
                    status: response.status,
                    templateId: fresh.aiSummary?.templateId,
                    idempotencyKey: fresh.aiSummary?.idempotencyKey,
                    attemptStartedAt: fresh.aiSummary?.attemptStartedAt,
                    inputTokens: response.tokenUsage.input,
                    outputTokens: response.tokenUsage.output,
                    errorCode: response.errorCode,
                    errorMessage: response.errorMessage,
                };
                await saveAiSummary(session.id, reconciled);
                onUpdate?.({ ...fresh, aiSummary: reconciled });
                if (!RUNNING.has(reconciled.status)) return;
            } catch {
                // Polling should not replace the primary error path.
            }

            timer = setTimeout(tick, POLL_INTERVAL_MS);
        }

        timer = setTimeout(tick, POLL_INTERVAL_MS);
        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [
        enabled,
        onUpdate,
        session,
        session?.aiSummary?.attemptStartedAt,
        session?.aiSummary?.status,
        session?.id,
        session?.serverSessionId,
    ]);

    return { lastSyncedAt };
}
