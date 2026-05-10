import Anthropic from '@anthropic-ai/sdk';

import finalSummaryPrompt from '../prompts/final-summary.md';
import type { BackendConfig, FinalizeReq } from './types';

export interface SummaryResult {
    sections: { title: string; lines: string[] }[];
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
        },
    },
} as const;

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
    lines.push('');
    lines.push('Entries (chronological):');
    lines.push(formatEntries(req.entries));
    if (missingLabels && missingLabels.length > 0) {
        lines.push('');
        lines.push(`Your previous response did not include sections for: ${missingLabels.map(l => `"${l}"`).join(', ')}. Include them now.`);
    }
    return lines.join('\n');
}

interface ParsedSummary { sections: { title: string; lines: string[] }[] }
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
    return { sections: out };
}

export const STUB_LINE = 'No matching observations captured.';

function normalizeKey(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeSummarySections(
    sections: { title: string; lines: string[] }[],
    expectedLabels: string[],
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
            .slice(0, 8);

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
    maxTokens: number,
): Promise<{ parsed: ParsedSummary | null; inputTokens: number; outputTokens: number }> {
    try {
        const res = await client.messages.create({
            model,
            max_tokens: maxTokens,
            system: finalSummaryPrompt,
            tools: [SUMMARY_TOOL],
            tool_choice: { type: 'tool', name: SUMMARY_TOOL.name },
            messages: [{ role: 'user', content: userMessage }],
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

    let userMessage = buildUserMessage(req);
    let totalInput = 0;
    let totalOutput = 0;

    for (let attempt = 0; attempt < 2; attempt++) {
        const { parsed, inputTokens, outputTokens } = await callAnthropic(client, model, userMessage, maxTokens);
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
        if (missing.length === 0 || attempt === 1) {
            const cleaned = normalizeSummarySections(parsed.sections, expectedLabels);
            return { sections: cleaned, inputTokens: totalInput, outputTokens: totalOutput, model };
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
