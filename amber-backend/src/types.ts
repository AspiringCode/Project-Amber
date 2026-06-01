// Source of truth for backend ↔ app contract.
// MUST stay in lockstep with project-amber/src/api/types.ts.
// When you change one, change the other.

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
    models: {
        summary: string;
        scoring: string;
        transcription: string;
        frameRanking: string;
    };
    features: {
        aiSummariesEnabled: boolean;
        preScoreMoments: boolean;
        continuousTranscription: boolean;
        visionEnabled: boolean;
        deepgramEnabled: boolean;
    };
    limits: {
        maxTokensSummary: number;
        rateLimitPerTokenPerHour: number;
        maxMomentsPerScoreCall: number;
        minMomentsForBatch: number;
        preScoreIntervalMs: number;
        maxMomentsForSummary: number;
        draftSummaryCooldownMs: number;
        draftSummaryMaxTokens: number;
        maxAudioFileBytes: number;
        maxVideoFileBytes: number;
        maxVideoDurationForTranscribe: number;
        framesPerVideoBase: number;
        framesPerVideoSlotMinutes: number;
        candidateFramesPerVideo: number;
        maxFrameDimensionPx: number;
    };
    triggers: { keywords: string[] };
    visualWeights: {
        sharpness: number;
        sceneDelta: number;
        motion: number;
        ocrTextDensity: number;
    };
    fusionWeights: {
        audio: number;
        visual: number;
    };
    prompts: { version: string };
}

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

export type FinalizeEntryKind = 'photo' | 'video' | 'audio' | 'note';

export interface FinalizeEntry {
    id: string;
    type: FinalizeEntryKind;
    timestamp: number;
    label?: string;
    text?: string;
    transcript?: string;
}

export type MomentKind = 'entry' | 'vad_peak' | 'keyword_hit';

export interface CandidateMoment {
    id: string;
    kind: MomentKind;
    detectedAt: number;
    startMs?: number;
    endMs?: number;
    refEntryId?: string;
    text?: string;
    keywordsHit?: string[];
    loudnessDb?: number;
    score?: number;
    oneLiner?: string;
    scoredAt?: number;
}

export interface ScoreMomentsReq {
    moments: CandidateMoment[];
}

export interface ScoreMomentsRes {
    scores: { id: string; score: number; oneLiner: string }[];
}

export interface DraftSummaryReq {
    entries: FinalizeEntry[];
    scoredMoments?: CandidateMoment[];
    runningTranscript?: string;
    startContext?: string;
}

export interface DraftSummaryRes {
    prose: string;
    updatedAt: number;
    tokenUsage: { input: number; output: number };
    cooldownRemainingMs?: number;
}

export interface FinalizeReq {
    entries: FinalizeEntry[];
    startContext?: string;
    templateId: string;
    templateFields: { id: string; label: string; type: 'text' | 'multiline' }[];
    idempotencyKey: string;
    scoredMoments?: CandidateMoment[];
    frameCaptions?: FrameCaption[];
    audioTranscripts?: AudioTranscriptInput[];
    videoTranscripts?: VideoTranscriptInput[];
}

export interface SummaryRes {
    status: SummaryStatus;
    updatedAt: number;
    sections: { title: string; lines: string[] }[];
    tokenUsage: { input: number; output: number };
    errorCode?: string;
    errorMessage?: string;
    cached?: boolean;
    highlights?: { title: string; lines: string[] }[];
}

export interface ApiErrorBody {
    error: { code: string; message: string; retryable: boolean };
}

export interface HealthRes {
    ok: true;
    version: string;
}

export interface TranscribeAudioRes {
    transcript: string;
    words: { word: string; startMs: number; endMs: number }[];
    durationSeconds: number;
}

export interface TranscribeVideoRes {
    transcript: string;
    words: { word: string; startMs: number; endMs: number }[];
    durationMs: number;
    scoredMoments: CandidateMoment[];
}

export interface FrameRankingInput {
    id: string;
    base64: string;
    mimeType: 'image/jpeg' | 'image/png';
    ocrText?: string;
    audioContext?: string;
    priorEntryContext?: string;
}

export interface FrameRankingResult {
    id: string;
    score: number;
    oneLiner: string;
}

export interface RankFramesReq {
    frames: FrameRankingInput[];
    sessionId: string;
    idempotencyKey: string;
}

export interface RankFramesRes {
    rankings: FrameRankingResult[];
    inputTokens: number;
    outputTokens: number;
}

export interface FrameCaption {
    entryId: string;
    timestampMs: number;
    oneLiner: string;
    base64: string;
}

export interface AudioTranscriptInput {
    entryId: string;
    transcript: string;
}

export interface VideoTranscriptInput {
    entryId: string;
    transcript: string;
    durationMs?: number;
}

// Token allowlist value shape (KV TOKENS namespace)
export interface TokenRecord {
    owner: string;
    dailyTokenBudget: number; // sum(input+output) tokens per UTC day
    createdAt?: number;
    label?: string;
}

// Cloudflare bindings
export interface Env {
    DB: D1Database;
    TOKENS: KVNamespace;
    CONFIG: KVNamespace;
    DRAFTS: KVNamespace;
    ANTHROPIC_API_KEY: string;
    DEEPGRAM_API_KEY: string;
    AMBER_VERSION: string;
    PROMPTS_VERSION: string;
}

// Hono context variables we set in middleware
export interface AppVars {
    owner: string;
    tokenRecord: TokenRecord;
}
