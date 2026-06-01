import * as FileSystem from 'expo-file-system/legacy';

import { BackendNotConfiguredError, resolveAuth } from './config';
import { ApiError } from './client';
import type { ApiErrorBody, TranscribeAudioRes, TranscribeVideoRes } from './types';

const defaultUploadTimeoutMs = 120000;

async function postFile(
    path: string,
    fileUri: string,
    mimeType: string,
    timeoutMs = defaultUploadTimeoutMs,
): Promise<Response> {
    const { url, token } = await resolveAuth();
    if (!url || !token) throw new BackendNotConfiguredError('Backend URL or token is not configured.');
    const info = await FileSystem.getInfoAsync(fileUri);
    if (!info.exists) throw new Error(`Local file missing: ${fileUri}`);

    const form = new FormData();
    form.append('file', {
        uri: fileUri,
        type: mimeType,
        name: fileUri.split('/').pop() ?? 'upload',
    } as never);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(`${url}${path}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: form,
            signal: controller.signal,
        });
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error(`Transcription upload timed out after ${Math.round(timeoutMs / 1000)}s.`);
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

async function readJsonOrThrow<T>(res: Response): Promise<T> {
    const text = await res.text();
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { throw new Error(`Non-JSON response: ${text.slice(0, 200)}`); }
    if (!res.ok) {
        throw new ApiError(res.status, parsed as ApiErrorBody, `Request failed (${res.status}).`);
    }
    return parsed as T;
}

export async function transcribeAudio(fileUri: string, mimeType = 'audio/mp4'): Promise<TranscribeAudioRes> {
    return readJsonOrThrow<TranscribeAudioRes>(await postFile('/v1/transcribe-audio', fileUri, mimeType));
}

export async function transcribeVideo(fileUri: string, mimeType = 'video/mp4'): Promise<TranscribeVideoRes> {
    return readJsonOrThrow<TranscribeVideoRes>(await postFile('/v1/transcribe-video', fileUri, mimeType, 120000));
}
