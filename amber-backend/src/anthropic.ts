import Anthropic from '@anthropic-ai/sdk';

import draftSummaryPrompt from '../prompts/draft-summary.md';
import finalSummaryPrompt from '../prompts/final-summary.md';
import rankFramesPrompt from '../prompts/rank-frames.md';
import scoreMomentsPrompt from '../prompts/score-moments.md';
import type { BackendConfig, CandidateMoment, FinalizeReq, FrameRankingInput, RankFramesRes, ScoreMomentsRes } from './types';

export interface SummaryResult {
    sections: { title: string; lines: string[] }[];
    highlights: { title: string; lines: string[] }[];
    inputTokens: number;
    outputTokens: number;
    model: string;
}

export interface ScoreMomentsResult extends ScoreMomentsRes {
    inputTokens: number;
    outputTokens: number;
    model: string;
}

export class AnthropicError extends Error {
    code: string;
    retryable: boolean;
    status: number;
    constructor(message: string, opts: { code: string; status: number; retryable: boolean }) {
        super(message);
        this.name = 'AnthropicError';
        this.code = opts.code;
        this.status = opts.status;
        this.retryable = opts.retryable;
    }
}

const SUMMARY_TOOL = {
    name: 'emit_summary',
    description: 'Emit the structured summary that fills every requested template field.',
    input_schema: {
        type: 'object',
        required: ['sections'],
        properties: {
            sections: {
                type: 'array',
                items: {
                    type: 'object',
                    required: ['title', 'lines'],
                    properties: {
                        title: { type: 'string' },
                        lines: { type: 'array', items: { type: 'string' } },
                    },
                },
            },
            highlights: {
                type: 'array',
                description: 'Optional list of important moments worth surfacing above the normal template sections.',
                items: {
                    type: 'object',
                    required: ['title', 'lines'],
                    properties: {
                        title: { type: 'string' },
                        lines: { type: 'array', items: { type: 'string' } },
                    },
                },
            },
        },
    },
} as const;

const SCORE_TOOL = {
    name: 'score_moments',
    description: 'Score candidate engineering moments for importance and provide one concise reason per moment.',
    input_schema: {
        type: 'object',
        required: ['scores'],
        properties: {
            scores: {
                type: 'array',
                items: {
                    type: 'object',
                    required: ['id', 'score', 'oneLiner'],
                    properties: {
                        id: { type: 'string' },
                        score: { type: 'number', minimum: 0, maximum: 1 },
                        oneLiner: { type: 'string' },
                    },
                },
            },
        },
    },
} as const;

const DRAFT_TOOL = {
    name: 'emit_draft',
    description: 'Emit the in-progress prose summary.',
    input_schema: {
        type: 'object',
        required: ['prose'],
        properties: {
            prose: { type: 'string' },
        },
    },
} as const;

export interface DraftSummaryResult {
    prose: string;
    inputTokens: number;
    outputTokens: number;
    model: string;
}

function formatEntries(entries: FinalizeReq['entries']): string {
    if (entries.length === 0) return '(no entries)';
    const sorted = [...entries].sort((a, b) => a.timestamp - b.timestamp);
    return sorted.map((e) => {
        const t = new Date(e.timestamp);
        const hh = String(t.getUTCHours()).padStart(2, '0');
        const mm = String(t.getUTCMinutes()).padStart(2, '0');
        const time = `[${hh}:${mm}]`;
        const label = e.label ? ` "${e.label}"` : '';
        switch (e.type) {
            case 'note':    return `${time} NOTE${label}: ${e.text ?? ''}`.trim();
            case 'audio':   return `${time} AUDIO${label}: ${e.transcript ?? '(no transcript)'}`.trim();
            case 'photo':   return `${time} PHOTO${label}`.trim();
            case 'video':   return `${time} VIDEO${label}`.trim();
        }
    }).join('\n');
}

function formatEntriesWithOverrides(req: FinalizeReq): string {
    const overrides = new Map((req.audioTranscripts ?? []).map(transcript => [transcript.entryId, transcript.transcript]));
    const entries = req.entries.map(entry => entry.type === 'audio' && overrides.has(entry.id)
        ? { ...entry, transcript: overrides.get(entry.id) }
        : entry);
    return formatEntries(entries);
}

function formatVideoTranscripts(req: FinalizeReq): string {
    const transcripts = req.videoTranscripts ?? [];
    if (transcripts.length === 0) return '';

    return transcripts.map(item => {
        const duration = typeof item.durationMs === 'number'
            ? ` duration=${Math.round(item.durationMs / 1000)}s`
            : '';
        const text = item.transcript.trim().slice(0, 16000);
        return `Video entry ${item.entryId}${duration} transcript:\n${text}`;
    }).join('\n\n');
}

function isCompetitionLogTemplate(req: FinalizeReq): boolean {
    if (req.templateId === 't-1' || req.templateId === 'competition-log') return true;
    const labels = new Set(req.templateFields.map(field => normalizeKey(field.label)));
    return labels.has('objective') && labels.has('changes made') && labels.has('results');
}

function formatMoments(moments?: CandidateMoment[], maxMoments = 8): string {
    const scored = (moments ?? [])
        .filter(moment => typeof moment.score === 'number')
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .slice(0, maxMoments);

    if (scored.length === 0) return '(no scored moments)';

    return scored.map(moment => {
        const label = moment.kind.replace('_', ' ');
        const score = (moment.score ?? 0).toFixed(2);
        const time = new Date(moment.detectedAt).toISOString();
        const keywords = moment.keywordsHit?.length ? ` keywords=${moment.keywordsHit.join(', ')}` : '';
        const text = moment.oneLiner || moment.text || `Moment from ${label}`;
        return `- ${moment.id} [${label}] score=${score} at ${time}${keywords}: ${text}`;
    }).join('\n');
}

function buildUserMessage(req: FinalizeReq, missingLabels?: string[]): string {
    const lines: string[] = [];
    if (req.startContext) {
        lines.push(`Session goal / context:\n${req.startContext}\n`);
    }
    lines.push(`Template id: ${req.templateId}`);
    lines.push(`Template fields (use these EXACT labels as section titles):`);
    for (const f of req.templateFields) {
        lines.push(`  - "${f.label}" (${f.type})`);
    }
    if (isCompetitionLogTemplate(req)) {
        lines.push('');
        lines.push('Competition Log output instructions:');
        lines.push('- Do not over-compress rich competition sessions. When substantial video/transcript evidence is present, use 5-10 bullets for major fields such as Objective, Changes Made, and Results.');
        lines.push('- The Objective field should be a comprehensive review of the session purpose, visible progression, and major spoken points, not a one-line caption of a single frame.');
        lines.push('- Cover the distinct visible slides/sections and spoken content across the timeline when the evidence is a pitch or slide-presentation video.');
    }
    lines.push('');
    lines.push('Entries (chronological):');
    lines.push(formatEntriesWithOverrides(req));
    const videoTranscriptBlock = formatVideoTranscripts(req);
    if (videoTranscriptBlock) {
        lines.push('');
        lines.push('Video transcripts (first-class spoken evidence):');
        lines.push(videoTranscriptBlock);
        lines.push('Use spoken video transcript details even when the matching slide/frame is visually plain or not selected as a highlight.');
    }
    if (req.frameCaptions?.length) {
        lines.push('');
        lines.push('Visual evidence frames attached below:');
        for (const frame of req.frameCaptions) {
            lines.push(`- Entry ${frame.entryId} frame at ${Math.round(frame.timestampMs / 1000)}s: ${frame.oneLiner || 'inspect the image directly'}`);
        }
        lines.push('Use these attached images as direct evidence. Do not require a Haiku score before using visible details from them.');
        lines.push('For pitch or slide-presentation videos, cover the distinct visible slides/sections across the timeline rather than focusing only on the single strongest frame.');
    }
    lines.push('');
    lines.push('Scored candidate moments for Highlights:');
    lines.push(formatMoments(req.scoredMoments));
    lines.push('Use these candidate moments only when they are supported by entries/transcripts. Omit highlights when nothing important is supported.');
    if (missingLabels && missingLabels.length > 0) {
        lines.push('');
        lines.push(`Your previous response did not include sections for: ${missingLabels.map(l => `"${l}"`).join(', ')}. Include them now.`);
    }
    return lines.join('\n');
}

function buildVisualRetryMessage(req: FinalizeReq): string {
    return [
        buildUserMessage(req),
        '',
        'Your previous response did not extract useful content from the visual evidence.',
        'Inspect the attached image frames directly and fill the template fields with visible, concrete observations.',
        'If this is a pitch or slide-presentation video, use the video transcript and the distributed timeline frames together so every visible section with supported spoken content is represented.',
        `Return "${STUB_LINE}" only for fields that truly cannot be supported after inspecting the images.`,
    ].join('\n');
}

interface ParsedSummary {
    sections: { title: string; lines: string[] }[];
    highlights?: { title: string; lines: string[] }[];
}
function parseToolInput(input: unknown): ParsedSummary | null {
    if (!input || typeof input !== 'object') return null;
    const sections = (input as { sections?: unknown }).sections;
    if (!Array.isArray(sections)) return null;
    const out: { title: string; lines: string[] }[] = [];
    for (const s of sections) {
        if (!s || typeof s !== 'object') return null;
        const title = (s as { title?: unknown }).title;
        const lines = (s as { lines?: unknown }).lines;
        if (typeof title !== 'string') return null;
        if (!Array.isArray(lines) || !lines.every(l => typeof l === 'string')) return null;
        out.push({ title, lines: lines as string[] });
    }

    let highlights: { title: string; lines: string[] }[] | undefined;
    const highlightsRaw = (input as { highlights?: unknown }).highlights;
    if (Array.isArray(highlightsRaw)) {
        highlights = [];
        for (const h of highlightsRaw) {
            if (!h || typeof h !== 'object') continue;
            const title = (h as { title?: unknown }).title;
            const lines = (h as { lines?: unknown }).lines;
            if (typeof title !== 'string') continue;
            if (!Array.isArray(lines) || !lines.every(l => typeof l === 'string')) continue;
            highlights.push({
                title: title.trim(),
                lines: (lines as string[]).map(line => line.trim()).filter(Boolean).slice(0, 5),
            });
        }
    }

    return { sections: out, highlights };
}

export const STUB_LINE = 'No matching observations captured.';

function normalizeKey(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeSummarySections(
    sections: { title: string; lines: string[] }[],
    expectedLabels: string[],
    lineCap: number,
): { title: string; lines: string[] }[] {
    // Map normalized-key -> canonical label, so 'changes made', 'Changes  Made',
    // and 'CHANGES MADE' all resolve back to whatever the template registered.
    const canonicalByKey = new Map<string, string>();
    for (const label of expectedLabels) {
        canonicalByKey.set(normalizeKey(label), label);
    }

    const byCanonical = new Map<string, string[]>();
    for (const section of sections) {
        const canonical = canonicalByKey.get(normalizeKey(section.title));
        if (!canonical || byCanonical.has(canonical)) continue;

        const lines = section.lines
            .map(line => line.trim())
            .filter(Boolean)
            .slice(0, lineCap);

        byCanonical.set(canonical, lines.length ? lines : [STUB_LINE]);
    }

    return expectedLabels.map(title => ({
        title,
        lines: byCanonical.get(title) ?? [STUB_LINE],
    }));
}

export function isAllStubs(sections: { title: string; lines: string[] }[]): boolean {
    return sections.length === 0
        || sections.every(s => s.lines.length === 1 && s.lines[0] === STUB_LINE);
}

async function callAnthropic(
    client: Anthropic,
    model: string,
    userMessage: string,
    req: FinalizeReq,
    maxTokens: number,
): Promise<{ parsed: ParsedSummary | null; inputTokens: number; outputTokens: number }> {
    try {
        const content: Record<string, unknown>[] = [{ type: 'text', text: userMessage }];
        for (const frame of req.frameCaptions ?? []) {
            content.push({
                type: 'text',
                text: `Attached visual evidence: entry ${frame.entryId}, frame at ${Math.round(frame.timestampMs / 1000)}s. Caption: ${frame.oneLiner || 'inspect image directly'}.`,
            });
            content.push({
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: frame.base64 },
            });
        }
        const res = await client.messages.create({
            model,
            max_tokens: maxTokens,
            system: finalSummaryPrompt,
            tools: [SUMMARY_TOOL],
            tool_choice: { type: 'tool', name: SUMMARY_TOOL.name },
            messages: [{ role: 'user', content: content as never }],
        });
        const block = res.content.find(contentBlock => contentBlock.type === 'tool_use');
        const parsed = block && block.type === 'tool_use' ? parseToolInput(block.input) : null;
        return {
            parsed,
            inputTokens: res.usage?.input_tokens ?? 0,
            outputTokens: res.usage?.output_tokens ?? 0,
        };
    } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        const retryable = status === 429 || status === 529 || status >= 500;
        throw new AnthropicError(
            (e as Error).message ?? 'Anthropic call failed',
            { code: 'ANTHROPIC_FAIL', status, retryable },
        );
    }
}

export async function generateSummary(
    apiKey: string,
    config: BackendConfig,
    req: FinalizeReq,
): Promise<SummaryResult> {
    const client = new Anthropic({ apiKey });
    const model = config.models.summary;
    const maxTokens = config.limits.maxTokensSummary;
    const expectedLabels = req.templateFields.map(f => f.label);
    const lineCap = isCompetitionLogTemplate(req) ? 12 : 8;

    let userMessage = buildUserMessage(req);
    let totalInput = 0;
    let totalOutput = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
        const { parsed, inputTokens, outputTokens } = await callAnthropic(client, model, userMessage, req, maxTokens);
        totalInput += inputTokens;
        totalOutput += outputTokens;

        if (!parsed) {
            // Malformed tool call. One retry with the same input; if still bad, fail.
            if (attempt === 0) continue;
            throw new AnthropicError('Model returned no valid emit_summary tool call.', {
                code: 'BAD_TOOL_OUTPUT',
                status: 502,
                retryable: false,
            });
        }

        const got = new Set(parsed.sections.map(s => normalizeKey(s.title)));
        const missing = expectedLabels.filter(l => !got.has(normalizeKey(l)));
        const cleaned = normalizeSummarySections(parsed.sections, expectedLabels, lineCap);
        const visualEvidencePresent = (req.frameCaptions?.length ?? 0) > 0;
        if (visualEvidencePresent && isAllStubs(cleaned) && attempt < 2) {
            userMessage = buildVisualRetryMessage(req);
            continue;
        }

        if (missing.length === 0 || attempt === 2) {
            const highlights = (parsed.highlights ?? [])
                .filter(highlight => highlight.title && highlight.lines.length > 0)
                .slice(0, 5);
            return { sections: cleaned, highlights, inputTokens: totalInput, outputTokens: totalOutput, model };
        }

        // Retry with a list of missing labels appended.
        userMessage = buildUserMessage(req, missing);
    }
    // Should be unreachable, but TS wants a return.
    throw new AnthropicError('generateSummary fell through without returning.', {
        code: 'INTERNAL',
        status: 500,
        retryable: false,
    });
}

const FRAME_RANKING_TOOL = {
    name: 'emit_frame_rankings',
    description: 'Emit per-frame documentation-worthiness rankings.',
    input_schema: {
        type: 'object',
        required: ['rankings'],
        properties: {
            rankings: {
                type: 'array',
                items: {
                    type: 'object',
                    required: ['id', 'score', 'oneLiner'],
                    properties: {
                        id: { type: 'string' },
                        score: { type: 'number', minimum: 0, maximum: 1 },
                        oneLiner: { type: 'string' },
                    },
                },
            },
        },
    },
} as const;

function parseFrameRankingInput(input: unknown): RankFramesRes['rankings'] {
    if (!input || typeof input !== 'object') return [];
    const raw = (input as { rankings?: unknown }).rankings;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(item => {
        if (!item || typeof item !== 'object') return [];
        const id = (item as { id?: unknown }).id;
        const score = (item as { score?: unknown }).score;
        const oneLiner = (item as { oneLiner?: unknown }).oneLiner;
        if (typeof id !== 'string' || typeof score !== 'number' || typeof oneLiner !== 'string') return [];
        return [{ id, score: Math.max(0, Math.min(1, score)), oneLiner: oneLiner.trim().slice(0, 180) }];
    });
}

export async function rankFrames(
    apiKey: string,
    config: BackendConfig,
    frames: FrameRankingInput[],
): Promise<RankFramesRes & { model: string }> {
    if (frames.length === 0) {
        return { rankings: [], inputTokens: 0, outputTokens: 0, model: config.models.frameRanking };
    }

    const client = new Anthropic({ apiKey });
    const model = config.models.frameRanking;
    const perFrameBlocks = frames.map((frame, idx) => {
        const parts = [`Frame #${idx + 1} id=${frame.id}`];
        if (frame.ocrText) parts.push(`OCR text: ${frame.ocrText.slice(0, 400)}`);
        if (frame.audioContext) parts.push(`Audio context: ${frame.audioContext.slice(0, 400)}`);
        if (frame.priorEntryContext) parts.push(`Prior entries: ${frame.priorEntryContext.slice(0, 300)}`);
        return parts.join('\n');
    }).join('\n\n');
    const text = rankFramesPrompt.replace('{{per_frame_blocks}}', perFrameBlocks);
    const content: Record<string, unknown>[] = [{ type: 'text', text }];
    for (const frame of frames) {
        content.push({
            type: 'image',
            source: { type: 'base64', media_type: frame.mimeType, data: frame.base64 },
        });
    }

    try {
        const res = await client.messages.create({
            model,
            max_tokens: 1024,
            system: 'Rank video frames for engineering documentation value.',
            tools: [FRAME_RANKING_TOOL],
            tool_choice: { type: 'tool', name: FRAME_RANKING_TOOL.name },
            messages: [{ role: 'user', content: content as never }],
        });
        const block = res.content.find(contentBlock => contentBlock.type === 'tool_use');
        const rankings = block && block.type === 'tool_use' ? parseFrameRankingInput(block.input) : [];
        const validIds = new Set(frames.map(frame => frame.id));
        return {
            rankings: rankings.filter(ranking => validIds.has(ranking.id)),
            inputTokens: res.usage?.input_tokens ?? 0,
            outputTokens: res.usage?.output_tokens ?? 0,
            model,
        };
    } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        const retryable = status === 429 || status === 529 || status >= 500;
        throw new AnthropicError(
            (e as Error).message ?? 'Anthropic frame ranking failed',
            { code: 'ANTHROPIC_FAIL', status, retryable },
        );
    }
}

function buildScoreMessage(moments: CandidateMoment[]): string {
    const payload = moments.map(moment => ({
        id: moment.id,
        kind: moment.kind,
        detectedAt: moment.detectedAt,
        text: moment.text,
        keywordsHit: moment.keywordsHit,
        loudnessDb: moment.loudnessDb,
        startMs: moment.startMs,
        endMs: moment.endMs,
    }));

    return [
        'Score each candidate moment from 0.0 to 1.0 for engineering-documentation importance.',
        'Higher scores mean the moment captures a decision, result, problem, important observation, or next step.',
        'Return one score for every input id.',
        '',
        JSON.stringify(payload),
    ].join('\n');
}

function parseScoreInput(input: unknown): ScoreMomentsRes | null {
    if (!input || typeof input !== 'object') return null;
    const scoresRaw = (input as { scores?: unknown }).scores;
    if (!Array.isArray(scoresRaw)) return null;

    const scores: ScoreMomentsRes['scores'] = [];
    for (const item of scoresRaw) {
        if (!item || typeof item !== 'object') continue;
        const id = (item as { id?: unknown }).id;
        const score = (item as { score?: unknown }).score;
        const oneLiner = (item as { oneLiner?: unknown }).oneLiner;
        if (typeof id !== 'string' || typeof score !== 'number' || typeof oneLiner !== 'string') continue;
        scores.push({
            id,
            score: Math.max(0, Math.min(1, score)),
            oneLiner: oneLiner.trim().slice(0, 180),
        });
    }

    return { scores };
}

export async function scoreMoments(
    apiKey: string,
    config: BackendConfig,
    moments: CandidateMoment[],
): Promise<ScoreMomentsResult> {
    const limited = moments.slice(0, config.limits.maxMomentsPerScoreCall);
    if (limited.length === 0) {
        return { scores: [], inputTokens: 0, outputTokens: 0, model: config.models.scoring };
    }

    const client = new Anthropic({ apiKey });
    const model = config.models.scoring;

    try {
        const res = await client.messages.create({
            model,
            max_tokens: 1200,
            system: scoreMomentsPrompt,
            tools: [SCORE_TOOL],
            tool_choice: { type: 'tool', name: SCORE_TOOL.name },
            messages: [{ role: 'user', content: buildScoreMessage(limited) }],
        });
        const block = res.content.find(contentBlock => contentBlock.type === 'tool_use');
        const parsed = block && block.type === 'tool_use' ? parseScoreInput(block.input) : null;
        if (!parsed) {
            throw new AnthropicError('Model returned no valid score_moments tool call.', {
                code: 'BAD_TOOL_OUTPUT',
                status: 502,
                retryable: false,
            });
        }

        const inputIds = new Set(limited.map(moment => moment.id));
        return {
            scores: parsed.scores.filter(score => inputIds.has(score.id)),
            inputTokens: res.usage?.input_tokens ?? 0,
            outputTokens: res.usage?.output_tokens ?? 0,
            model,
        };
    } catch (e) {
        if (e instanceof AnthropicError) throw e;
        const status = (e as { status?: number }).status ?? 0;
        const retryable = status === 429 || status === 529 || status >= 500;
        throw new AnthropicError(
            (e as Error).message ?? 'Anthropic scoring call failed',
            { code: 'ANTHROPIC_FAIL', status, retryable },
        );
    }
}

function buildDraftUserMessage(req: {
    entries: FinalizeReq['entries'];
    scoredMoments?: CandidateMoment[];
    runningTranscript?: string;
    startContext?: string;
}): string {
    const lines: string[] = [];
    if (req.startContext) {
        lines.push(`Session goal / context:\n${req.startContext}\n`);
    }
    lines.push('Entries (chronological):');
    lines.push(formatEntries(req.entries));
    lines.push('');
    lines.push('Top scored moments:');
    lines.push(formatMoments(req.scoredMoments));
    if (req.runningTranscript?.trim()) {
        lines.push('');
        lines.push('Running transcript (recent spoken audio):');
        lines.push(req.runningTranscript.trim().slice(-2000));
    }
    return lines.join('\n');
}

function parseDraftToolInput(input: unknown): string | null {
    if (!input || typeof input !== 'object') return null;
    const prose = (input as { prose?: unknown }).prose;
    if (typeof prose !== 'string') return null;
    return prose.trim();
}

export async function generateDraftSummary(
    apiKey: string,
    config: BackendConfig,
    req: {
        entries: FinalizeReq['entries'];
        scoredMoments?: CandidateMoment[];
        runningTranscript?: string;
        startContext?: string;
    },
): Promise<DraftSummaryResult> {
    const client = new Anthropic({ apiKey });
    const model = config.models.summary;
    const maxTokens = config.limits.draftSummaryMaxTokens;

    try {
        const res = await client.messages.create({
            model,
            max_tokens: maxTokens,
            system: draftSummaryPrompt,
            tools: [DRAFT_TOOL],
            tool_choice: { type: 'tool', name: DRAFT_TOOL.name },
            messages: [{ role: 'user', content: buildDraftUserMessage(req) }],
        });
        const block = res.content.find(contentBlock => contentBlock.type === 'tool_use');
        const prose = block && block.type === 'tool_use' ? parseDraftToolInput(block.input) : null;
        if (!prose) {
            throw new AnthropicError('Model returned no valid emit_draft tool call.', {
                code: 'BAD_TOOL_OUTPUT',
                status: 502,
                retryable: false,
            });
        }
        return {
            prose,
            inputTokens: res.usage?.input_tokens ?? 0,
            outputTokens: res.usage?.output_tokens ?? 0,
            model,
        };
    } catch (e) {
        if (e instanceof AnthropicError) throw e;
        const status = (e as { status?: number }).status ?? 0;
        const retryable = status === 429 || status === 529 || status >= 500;
        throw new AnthropicError(
            (e as Error).message ?? 'Anthropic draft call failed',
            { code: 'ANTHROPIC_FAIL', status, retryable },
        );
    }
}
