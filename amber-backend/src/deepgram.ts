import type { BackendConfig, Env } from './types';

export class DeepgramError extends Error {
    code: string;
    status: number;
    retryable: boolean;

    constructor(message: string, opts: { code: string; status: number; retryable: boolean }) {
        super(message);
        this.name = 'DeepgramError';
        this.code = opts.code;
        this.status = opts.status;
        this.retryable = opts.retryable;
    }
}

export interface DeepgramWord {
    word: string;
    startMs: number;
    endMs: number;
}

export interface DeepgramTranscribeResult {
    text: string;
    words: DeepgramWord[];
    durationSeconds: number;
    model: string;
}

interface DeepgramApiResponse {
    metadata?: { duration?: number };
    results?: {
        channels?: {
            alternatives?: {
                transcript?: string;
                words?: { word: string; start: number; end: number; punctuated_word?: string }[];
            }[];
        }[];
    };
}

const ENDPOINT = 'https://api.deepgram.com/v1/listen';

function buildUrl(model: string): string {
    const params = new URLSearchParams({
        model,
        punctuate: 'true',
        smart_format: 'true',
        utterances: 'false',
        diarize: 'false',
    });
    return `${ENDPOINT}?${params.toString()}`;
}

async function callOnce(
    apiKey: string,
    url: string,
    audio: ArrayBuffer,
    contentType: string,
): Promise<DeepgramApiResponse> {
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: `Token ${apiKey}`,
            'Content-Type': contentType,
        },
        body: audio,
    });
    if (!res.ok) {
        const body = await res.text();
        const retryable = res.status === 429 || res.status >= 500;
        throw new DeepgramError(`Deepgram ${res.status}: ${body.slice(0, 200)}`, {
            code: `DEEPGRAM_${res.status}`,
            status: res.status,
            retryable,
        });
    }
    return (await res.json()) as DeepgramApiResponse;
}

export async function transcribeAudio(
    env: Env,
    config: BackendConfig,
    audio: ArrayBuffer,
    contentType: string,
): Promise<DeepgramTranscribeResult> {
    if (!env.DEEPGRAM_API_KEY) {
        throw new DeepgramError('DEEPGRAM_API_KEY is not configured.', {
            code: 'NO_API_KEY',
            status: 500,
            retryable: false,
        });
    }

    const model = config.models.transcription || 'nova-2';
    const url = buildUrl(model);

    let body: DeepgramApiResponse;
    try {
        body = await callOnce(env.DEEPGRAM_API_KEY, url, audio, contentType);
    } catch (e) {
        if (e instanceof DeepgramError && e.retryable) {
            await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 400));
            body = await callOnce(env.DEEPGRAM_API_KEY, url, audio, contentType);
        } else {
            throw e;
        }
    }

    const alt = body.results?.channels?.[0]?.alternatives?.[0];
    const text = alt?.transcript ?? '';
    const words = (alt?.words ?? []).map(word => ({
        word: word.punctuated_word ?? word.word,
        startMs: Math.round(word.start * 1000),
        endMs: Math.round(word.end * 1000),
    }));

    return {
        text,
        words,
        durationSeconds: body.metadata?.duration ?? 0,
        model,
    };
}
