import * as ImageManipulator from 'expo-image-manipulator';
import * as VideoThumbnails from 'expo-video-thumbnails';

import { ApiError, request } from './client';
import { fetchBackendConfig } from './health';
import { rankFrames as rankFramesApi } from './rankFrames';
import { registerSession } from './sessions';
import { computeIdempotencyKey, hasGeneratableContent } from './summaryQueue';
import { transcribeAudio, transcribeVideo } from './transcribe';
import { computeCoverageFrameTimes, computeFrameBudget, fuseAudioVisual } from './videoFrameSelector';
import { analyzeVideo } from '../capture/videoAnalyzer';
import { saveAiSummary, saveVideoAnalysis, updateEntryCaption, updateEntryTranscript } from '../store/storage';
import type { AiSummary, AudioEntry, MediaEntry, Session, SessionEntry, Template, VideoAnalysis } from '../types';
import type { AudioTranscriptInput, FinalizeEntry, FinalizeReq, FrameCaption, FrameRankingInput, SummaryRes, VideoTranscriptInput } from './types';

export interface RequestSummaryArgs {
    session: Session;
    entries: SessionEntry[];
    template: Template;
}

export type ProgressStep = 'transcribe' | 'analyze' | 'summarize';
export interface ProgressEvent {
    step: ProgressStep;
    status: 'started' | 'completed' | 'failed';
    elapsedMs?: number;
}

export type ProgressCallback = (event: ProgressEvent) => void;

const summarizeTimeoutMs = 90000;
const videoTranscriptionTimeoutMs = 120000;
const audioTranscriptionTimeoutMs = 120000;
const videoAnalysisTimeoutMs = 15000;
const frameRankingTimeoutMs = 20000;
const frameEncodingTimeoutMs = 8000;
const coverageFrameMaxDimensionPx = 768;
const frameCaptionDuplicateWindowMs = 750;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
        return await Promise.race([
            promise,
            new Promise<T>((_, reject) => {
                timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function toFinalizeEntry(entry: SessionEntry): FinalizeEntry {
    const base: FinalizeEntry = { id: entry.id, type: entry.type, timestamp: entry.timestamp };
    if (entry.label) base.label = entry.label;
    if (entry.type === 'note') base.text = entry.text;
    if (entry.type === 'audio') base.transcript = entry.transcript;
    return base;
}

async function imageToBase64(uri: string, width: number): Promise<string | null> {
    const resized = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width } }],
        { base64: true, format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 },
    );
    return resized.base64 ?? null;
}

async function createBasicVideoFrameCaption(
    video: MediaEntry,
    timestampMs: number,
    maxFrameDimensionPx: number,
): Promise<FrameCaption | null> {
    try {
        const thumbUri = timestampMs === 0 && video.thumbnailUri
            ? video.thumbnailUri
            : (await withTimeout(
                VideoThumbnails.getThumbnailAsync(video.uri, { time: timestampMs, quality: 0.65 }),
                frameEncodingTimeoutMs,
                'Basic video thumbnail',
            )).uri;
        const base64 = await withTimeout(
            imageToBase64(thumbUri, maxFrameDimensionPx),
            frameEncodingTimeoutMs,
            'Basic video frame encoding',
        );
        if (!base64) return null;
        return {
            entryId: video.id,
            timestampMs,
            oneLiner: video.label || 'Video frame',
            base64,
        };
    } catch (error) {
        console.warn('Basic video frame extraction failed.', error);
        return null;
    }
}

function pushUniqueFrameCaption(
    frameCaptions: FrameCaption[],
    caption: FrameCaption | null,
    duplicateWindowMs = frameCaptionDuplicateWindowMs,
): void {
    if (!caption) return;
    const duplicate = frameCaptions.some(existing =>
        existing.entryId === caption.entryId
        && Math.abs(existing.timestampMs - caption.timestampMs) <= duplicateWindowMs,
    );
    if (!duplicate) frameCaptions.push(caption);
}

async function postSummary(
    serverId: string,
    body: FinalizeReq,
    timeoutMs = summarizeTimeoutMs,
): Promise<SummaryRes> {
    return request<SummaryRes>(`/v1/sessions/${serverId}/summarize`, {
        method: 'POST',
        body,
        timeoutMs,
        retries: 0,
    });
}

export async function requestSummary(args: RequestSummaryArgs, onProgress?: ProgressCallback): Promise<AiSummary> {
    const { session, entries, template } = args;
    const config = await fetchBackendConfig();
    const previousSections = session.aiSummary?.sections ?? [];
    const startedAt = Date.now();

    if (!hasGeneratableContent(entries) && !entries.some(entry => entry.type === 'video' || entry.type === 'photo')) {
        const skipped: AiSummary = {
            sections: previousSections,
            updatedAt: Date.now(),
            status: 'idle',
            templateId: template.id,
            errorMessage: 'No content to summarize.',
        };
        await saveAiSummary(session.id, skipped);
        return skipped;
    }

    await saveAiSummary(session.id, {
        sections: previousSections,
        updatedAt: startedAt,
        status: 'registering',
        templateId: template.id,
        attemptStartedAt: startedAt,
    });

    try {
        const serverId = await registerSession(session, template);
        const audioTranscripts: AudioTranscriptInput[] = [];

        onProgress?.({ step: 'transcribe', status: 'started' });
        const transcribeStart = Date.now();
        try {
            if (config.features.deepgramEnabled) {
                for (const entry of entries) {
                    if (entry.type !== 'audio') continue;
                    const audio = entry as AudioEntry;
                    if (audio.transcript) {
                        audioTranscripts.push({ entryId: audio.id, transcript: audio.transcript });
                        continue;
                    }
                    if (!audio.uri) {
                        if (audio.transcript) audioTranscripts.push({ entryId: audio.id, transcript: audio.transcript });
                        continue;
                    }
                    try {
                        const result = await withTimeout(
                            transcribeAudio(audio.uri, 'audio/mp4'),
                            audioTranscriptionTimeoutMs,
                            'Audio transcription',
                        );
                        await updateEntryTranscript(session.id, audio.id, result.transcript, 'complete');
                        audioTranscripts.push({ entryId: audio.id, transcript: result.transcript });
                    } catch (error) {
                        if (audio.transcript) {
                            await updateEntryTranscript(session.id, audio.id, audio.transcript, 'failed');
                            audioTranscripts.push({ entryId: audio.id, transcript: audio.transcript });
                            console.warn('Audio transcription failed; using captured native transcript.', error);
                            continue;
                        }
                        await updateEntryTranscript(session.id, audio.id, '', 'failed');
                        console.warn('Audio transcription failed with no fallback transcript.', error);
                    }
                }
            }
            onProgress?.({ step: 'transcribe', status: 'completed', elapsedMs: Date.now() - transcribeStart });
        } catch (error) {
            onProgress?.({ step: 'transcribe', status: 'failed', elapsedMs: Date.now() - transcribeStart });
            throw error;
        }

        const frameCaptions: FrameCaption[] = [];
        const videoTranscripts: VideoTranscriptInput[] = [];
        const analyses: VideoAnalysis[] = [...(session.videoAnalysis ?? [])];

        onProgress?.({ step: 'analyze', status: 'started' });
        const analyzeStart = Date.now();
        try {
            // Always encode photos — no feature flag needed, it's just a resize.
            const photos = entries.filter((entry): entry is MediaEntry => entry.type === 'photo');
            const photoBase64 = new Map<string, string>();
            for (const photo of photos) {
                try {
                    const base64 = await imageToBase64(photo.uri, config.limits.maxFrameDimensionPx ?? 1024);
                    if (base64) photoBase64.set(photo.id, base64);
                } catch {
                    // Best-effort — skip photos that can't be read.
                }
            }

            if (config.features.visionEnabled) {
                const videos = entries.filter((entry): entry is MediaEntry => entry.type === 'video');
                for (const video of videos) {
                    const durationMs = video.durationMs ?? 15000;
                    const coverageFrameTimes = computeCoverageFrameTimes(durationMs);
                    for (const timestampMs of coverageFrameTimes) {
                        const frame = await createBasicVideoFrameCaption(
                            video,
                            timestampMs,
                            Math.min(config.limits.maxFrameDimensionPx, coverageFrameMaxDimensionPx),
                        );
                        pushUniqueFrameCaption(frameCaptions, frame);
                    }

                    try {
                        let audioMoments = session.candidateMoments ?? [];
                        if (config.features.deepgramEnabled) {
                            try {
                                const transcript = await withTimeout(
                                    transcribeVideo(video.uri, 'video/mp4'),
                                    videoTranscriptionTimeoutMs,
                                    'Video transcription',
                                );
                                if (transcript.transcript.trim()) {
                                    videoTranscripts.push({
                                        entryId: video.id,
                                        transcript: transcript.transcript,
                                        durationMs: transcript.durationMs,
                                    });
                                }
                                audioMoments = transcript.scoredMoments;
                            } catch {
                                audioMoments = session.candidateMoments ?? [];
                            }
                        }

                        const budget = computeFrameBudget(durationMs, config.limits);
                        const visualCandidates = await withTimeout(
                            analyzeVideo(video.uri, durationMs, {
                                weights: config.visualWeights,
                                candidateLimit: budget.candidateCount,
                                dedupChiSquaredThreshold: 0.05,
                            }),
                            videoAnalysisTimeoutMs,
                            'Video frame analysis',
                        );
                        const fused = fuseAudioVisual(visualCandidates, audioMoments, config.fusionWeights)
                            .sort((a, b) => b.score - a.score)
                            .slice(0, budget.candidateCount);

                        const rankInputs: FrameRankingInput[] = [];
                        for (const candidate of fused) {
                            const base64 = await withTimeout(
                                imageToBase64(candidate.thumbnailUri, 512),
                                frameEncodingTimeoutMs,
                                'Frame encoding',
                            );
                            if (!base64) continue;
                            const overlap = audioMoments.find(moment =>
                                (moment.startMs ?? 0) <= candidate.timestampMs + 1500
                                && (moment.endMs ?? 0) >= candidate.timestampMs - 1500,
                            );
                            rankInputs.push({
                                id: `${video.id}-${candidate.timestampMs}`,
                                base64,
                                mimeType: 'image/jpeg',
                                ocrText: candidate.ocrText || undefined,
                                audioContext: overlap?.text,
                            });
                        }

                        let rankings = rankInputs.length
                            ? (await withTimeout(
                                rankFramesApi(session.id, rankInputs, `${session.id}:${video.id}`),
                                frameRankingTimeoutMs,
                                'Frame ranking',
                            )).rankings
                            : [];
                        if (rankings.length === 0 && fused.length > 0) {
                            rankings = fused.slice(0, budget.K).map(candidate => ({
                                id: `${video.id}-${candidate.timestampMs}`,
                                score: candidate.score,
                                oneLiner: candidate.ocrText || video.label || 'Selected video frame',
                            }));
                        }
                        const selected = rankings.sort((a, b) => b.score - a.score).slice(0, budget.K);

                        const analysis: VideoAnalysis = {
                            entryId: video.id,
                            audioMoments,
                            selectedFrames: selected.map(ranking => {
                                const timestampMs = Number(ranking.id.split('-').pop() ?? '0');
                                const candidate = fused.find(item => item.timestampMs === timestampMs);
                                return {
                                    timestampMs,
                                    sharpness: candidate?.sharpness ?? 0,
                                    sceneDelta: candidate?.sceneDelta ?? 0,
                                    motion: candidate?.motion ?? 0,
                                    ocrText: candidate?.ocrText,
                                    haikuScore: ranking.score,
                                    haikuOneLiner: ranking.oneLiner,
                                };
                            }),
                            analyzedAt: Date.now(),
                        };
                        const existingIdx = analyses.findIndex(item => item.entryId === video.id);
                        if (existingIdx >= 0) analyses[existingIdx] = analysis; else analyses.push(analysis);

                        if (analysis.selectedFrames.length > 0) {
                            await updateEntryCaption(session.id, video.id, {
                                aiCaption: analysis.selectedFrames[0].haikuOneLiner || undefined,
                                aiFrameCaptions: analysis.selectedFrames.map(frame => ({
                                    timestampMs: frame.timestampMs,
                                    caption: frame.haikuOneLiner,
                                })),
                            });
                        }

                        for (const frame of analysis.selectedFrames) {
                            const thumb = await withTimeout(
                                VideoThumbnails.getThumbnailAsync(video.uri, { time: frame.timestampMs, quality: 0.8 }),
                                frameEncodingTimeoutMs,
                                'Selected frame thumbnail',
                            );
                            const base64 = await withTimeout(
                                imageToBase64(thumb.uri, config.limits.maxFrameDimensionPx),
                                frameEncodingTimeoutMs,
                                'Selected frame encoding',
                            );
                            if (base64) {
                                pushUniqueFrameCaption(frameCaptions, {
                                    entryId: video.id,
                                    timestampMs: frame.timestampMs,
                                    oneLiner: frame.haikuOneLiner,
                                    base64,
                                });
                            }
                        }
                    } catch (error) {
                        console.warn('Video analysis failed; continuing with text and labels only.', error);
                    }
                }
                if (analyses.length > 0) await saveVideoAnalysis(session.id, analyses);

                // Optionally run Haiku ranking on photos to get AI one-liners as captions.
                const photoRankInputs: FrameRankingInput[] = [];
                for (const photo of photos) {
                    const base64 = photoBase64.get(photo.id);
                    if (!base64) continue;
                    photoRankInputs.push({
                        id: photo.id,
                        base64,
                        mimeType: 'image/jpeg',
                        priorEntryContext: photo.label || undefined,
                    });
                }

                if (photoRankInputs.length > 0) {
                    try {
                        const ranked = await withTimeout(
                            rankFramesApi(session.id, photoRankInputs, `${session.id}:photos`),
                            frameRankingTimeoutMs,
                            'Photo ranking',
                        );
                        for (const ranking of ranked.rankings) {
                            if (ranking.oneLiner) {
                                await updateEntryCaption(session.id, ranking.id, { aiCaption: ranking.oneLiner });
                            }
                        }
                    } catch {
                        // Captioning failed — photos still go to Claude without one-liners.
                    }
                }
            }

            // Push all encoded photos into frameCaptions regardless of visionEnabled.
            for (const photo of photos) {
                const base64 = photoBase64.get(photo.id);
                if (!base64) continue;
                pushUniqueFrameCaption(frameCaptions, {
                    entryId: photo.id,
                    timestampMs: photo.timestamp,
                    oneLiner: photo.label || 'Photo capture',
                    base64,
                });
            }

            onProgress?.({ step: 'analyze', status: 'completed', elapsedMs: Date.now() - analyzeStart });
        } catch (error) {
            onProgress?.({ step: 'analyze', status: 'failed', elapsedMs: Date.now() - analyzeStart });
            throw error;
        }

        onProgress?.({ step: 'summarize', status: 'started' });
        const summarizeStart = Date.now();
        try {
            const idempotencyKey = computeIdempotencyKey(template.id, entries);
            const body: FinalizeReq = {
                entries: entries.map(toFinalizeEntry),
                startContext: session.startContext,
                templateId: template.id,
                templateFields: template.fields,
                idempotencyKey,
                scoredMoments: session.candidateMoments,
                frameCaptions: frameCaptions.length > 0 ? frameCaptions : undefined,
                audioTranscripts: audioTranscripts.length > 0 ? audioTranscripts : undefined,
                videoTranscripts: videoTranscripts.length > 0 ? videoTranscripts : undefined,
            };

            let response: SummaryRes;
            try {
                response = await postSummary(serverId, body);
            } catch (error) {
                if (frameCaptions.length === 0) throw error;
                console.warn('Vision summary failed; retrying summary without image frames.', error);
                response = await postSummary(serverId, { ...body, frameCaptions: undefined });
            }
            const summary: AiSummary = {
                sections: response.sections,
                updatedAt: response.updatedAt || Date.now(),
                status: response.status,
                templateId: template.id,
                idempotencyKey,
                inputTokens: response.tokenUsage.input,
                outputTokens: response.tokenUsage.output,
                errorCode: response.errorCode,
                errorMessage: response.errorMessage,
                highlights: response.highlights,
            };
            await saveAiSummary(session.id, summary);
            onProgress?.({ step: 'summarize', status: 'completed', elapsedMs: Date.now() - summarizeStart });
            return summary;
        } catch (error) {
            onProgress?.({ step: 'summarize', status: 'failed', elapsedMs: Date.now() - summarizeStart });
            throw error;
        }
    } catch (error) {
        // Save error status so the export screen shows a retry button instead of
        // getting stuck on the 'registering' spinner we wrote before this block.
        const failed: AiSummary = {
            sections: previousSections,
            updatedAt: Date.now(),
            status: 'error',
            templateId: template.id,
            errorCode: error instanceof ApiError ? error.code : 'UNKNOWN',
            errorMessage: error instanceof Error ? error.message : 'Unknown error',
        };
        await saveAiSummary(session.id, failed);
        throw error;
    }
}
