import { ApiError, request } from './client';
import type { DraftSummaryReq, DraftSummaryRes, FinalizeEntry } from './types';
import type {
    CandidateMoment,
    Session,
    SessionEntry,
} from '../types';

export class DraftCooldownError extends Error {
    cooldownRemainingMs: number;

    constructor(remainingMs: number) {
        super(`Please wait ${Math.ceil(remainingMs / 1000)}s before another draft.`);
        this.name = 'DraftCooldownError';
        this.cooldownRemainingMs = remainingMs;
    }
}

function toFinalizeEntry(entry: SessionEntry): FinalizeEntry {
    const base: FinalizeEntry = { id: entry.id, type: entry.type, timestamp: entry.timestamp };
    if (entry.label) base.label = entry.label;
    if (entry.type === 'note') base.text = entry.text;
    if (entry.type === 'audio') base.transcript = entry.transcript;
    return base;
}

export interface RequestDraftArgs {
    serverSessionId: string;
    session: Session;
    entries: SessionEntry[];
    runningTranscript?: string;
}

export async function requestDraftSummary(args: RequestDraftArgs): Promise<DraftSummaryRes> {
    const scored = (args.session.candidateMoments ?? [])
        .filter((moment: CandidateMoment) => typeof moment.score === 'number');

    const body: DraftSummaryReq = {
        entries: args.entries.map(toFinalizeEntry),
        scoredMoments: scored,
        runningTranscript: args.runningTranscript,
        startContext: args.session.startContext,
    };

    try {
        return await request<DraftSummaryRes>(
            `/v1/sessions/${args.serverSessionId}/draft-summary`,
            { method: 'POST', body, retries: 0, timeoutMs: 30000 },
        );
    } catch (err) {
        if (err instanceof ApiError && err.status === 429) {
            throw new DraftCooldownError(parseCooldownFromMessage(err.message));
        }
        throw err;
    }
}

function parseCooldownFromMessage(message: string): number {
    const match = message.match(/wait\s+(\d+)s/i);
    if (match?.[1]) return Number(match[1]) * 1000;
    return 30_000;
}
