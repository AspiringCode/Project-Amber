import { Hono } from 'hono';

import { jsonError } from '../auth';
import { DeepgramError, transcribeAudio } from '../deepgram';
import { recordTokenUsage } from '../db';
import { detectVideoMoments } from '../videoMoments';
import { fallbackConfig } from './config';
import type { AppVars, BackendConfig, Env, TranscribeAudioRes, TranscribeVideoRes } from '../types';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

async function loadConfig(env: Env): Promise<BackendConfig> {
    const raw = await env.CONFIG.get('current');
    if (!raw) return { ...fallbackConfig, prompts: { version: env.PROMPTS_VERSION } };
    try {
        const parsed = JSON.parse(raw) as Partial<BackendConfig>;
        return {
            models: { ...fallbackConfig.models, ...(parsed.models ?? {}) },
            features: { ...fallbackConfig.features, ...(parsed.features ?? {}) },
            limits: { ...fallbackConfig.limits, ...(parsed.limits ?? {}) },
            triggers: { ...fallbackConfig.triggers, ...(parsed.triggers ?? {}) },
            visualWeights: { ...fallbackConfig.visualWeights, ...(parsed.visualWeights ?? {}) },
            fusionWeights: { ...fallbackConfig.fusionWeights, ...(parsed.fusionWeights ?? {}) },
            prompts: { version: parsed.prompts?.version ?? env.PROMPTS_VERSION },
        };
    } catch {
        return { ...fallbackConfig, prompts: { version: env.PROMPTS_VERSION } };
    }
}

function deepgramError(c: Parameters<typeof jsonError>[0], error: unknown): Response {
    const code = error instanceof DeepgramError ? error.code : 'INTERNAL';
    const message = error instanceof Error ? error.message : 'Unknown error';
    const status: 400 | 401 | 429 | 500 =
        error instanceof DeepgramError && (error.status === 400 || error.status === 401 || error.status === 429)
            ? error.status
            : 500;
    return jsonError(c, status, code, message, error instanceof DeepgramError ? error.retryable : true);
}

function isUploadFile(value: unknown): value is File {
    return typeof value === 'object'
        && value !== null
        && 'arrayBuffer' in value
        && typeof value.arrayBuffer === 'function'
        && 'size' in value;
}

router.post('/transcribe-audio', async (c) => {
    const owner = c.get('owner');
    const config = await loadConfig(c.env);
    if (!config.features.deepgramEnabled) {
        return jsonError(c, 403, 'DEEPGRAM_DISABLED', 'Deepgram transcription is disabled.');
    }

    const form = await c.req.formData();
    const file = form.get('file');
    if (!isUploadFile(file)) return jsonError(c, 400, 'NO_FILE', 'Missing file field.');
    if (file.size > config.limits.maxAudioFileBytes) {
        return jsonError(c, 400, 'FILE_TOO_LARGE', `Audio file exceeds ${config.limits.maxAudioFileBytes} bytes.`);
    }

    try {
        const result = await transcribeAudio(c.env, config, await file.arrayBuffer(), file.type || 'audio/mp4');
        await recordTokenUsage(c.env, owner, `deepgram-${result.model}`, Math.ceil(result.durationSeconds), 0);
        const res: TranscribeAudioRes = {
            transcript: result.text,
            words: result.words,
            durationSeconds: result.durationSeconds,
        };
        return c.json(res);
    } catch (error) {
        return deepgramError(c, error);
    }
});

router.post('/transcribe-video', async (c) => {
    const owner = c.get('owner');
    const config = await loadConfig(c.env);
    if (!config.features.deepgramEnabled) {
        return jsonError(c, 403, 'DEEPGRAM_DISABLED', 'Deepgram transcription is disabled.');
    }

    const form = await c.req.formData();
    const file = form.get('file');
    if (!isUploadFile(file)) return jsonError(c, 400, 'NO_FILE', 'Missing file field.');
    if (file.size > config.limits.maxVideoFileBytes) {
        return jsonError(c, 400, 'FILE_TOO_LARGE', `Video file exceeds ${config.limits.maxVideoFileBytes} bytes.`);
    }

    try {
        const result = await transcribeAudio(c.env, config, await file.arrayBuffer(), file.type || 'video/mp4');
        if (result.durationSeconds > config.limits.maxVideoDurationForTranscribe) {
            return jsonError(c, 400, 'VIDEO_TOO_LONG', `Video duration exceeds ${config.limits.maxVideoDurationForTranscribe}s.`);
        }
        await recordTokenUsage(c.env, owner, `deepgram-${result.model}`, Math.ceil(result.durationSeconds), 0);
        const res: TranscribeVideoRes = {
            transcript: result.text,
            words: result.words,
            durationMs: Math.round(result.durationSeconds * 1000),
            scoredMoments: detectVideoMoments(result.words, config.triggers.keywords),
        };
        return c.json(res);
    } catch (error) {
        return deepgramError(c, error);
    }
});

export default router;
