// Shared API types between the Expo app and amber-backend.
// IMPORTANT: this file is the source of truth on the app side. The matching
// file in amber-backend/src/types.ts must stay in lockstep. When you change
// one, change the other.

export type SummaryStatus =
    | 'idle'
    | 'registering'
    | 'generating'
    | 'persisting'
    | 'final'
    | 'error'
    | 'cancelled'
    | 'draft'
    | 'pending';

export interface BackendConfig {
    models: { summary: string };
    features: { aiSummariesEnabled: boolean };
    limits: {
        maxTokensSummary: number;
        rateLimitPerTokenPerHour: number;
    };
    prompts: { version: string };
}

// POST /v1/sessions
export interface StartSessionReq {
    clientSessionId: string;
    projectId: string;
    title: string;
    startContext?: string;
    templateId?: string;
    templateFields?: { id: string; label: string; type: 'text' | 'multiline' }[];
    startedAt: number;
}

export interface StartSessionRes {
    serverSessionId: string;
}

// POST /v1/sessions/:id/summarize
export type FinalizeEntryKind = 'photo' | 'video' | 'audio' | 'note';

export interface FinalizeEntry {
    id: string;
    type: FinalizeEntryKind;
    timestamp: number;
    label?: string;
    text?: string;       // for note entries
    transcript?: string; // for audio entries
}

export interface FinalizeReq {
    entries: FinalizeEntry[];
    startContext?: string;
    templateId: string;
    templateFields: { id: string; label: string; type: 'text' | 'multiline' }[];
    idempotencyKey: string;
}

export interface SummaryRes {
    status: SummaryStatus;
    updatedAt: number;
    sections: { title: string; lines: string[] }[];
    tokenUsage: { input: number; output: number };
    errorCode?: string;
    errorMessage?: string;
    cached?: boolean;
}

// Uniform error envelope returned by the backend on 4xx/5xx
export interface ApiErrorBody {
    error: {
        code: string;
        message: string;
        retryable: boolean;
    };
}

// Health
export interface HealthRes {
    ok: true;
    version: string;
}
