import {
    RecordingPresets,
    requestRecordingPermissionsAsync,
    setAudioModeAsync,
    useAudioRecorder,
    useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';

import type { AmbientRecording, AmbientStatus, AudioSegment } from '../types';
import {
    LOW_DISK_THRESHOLD_MB,
    ROTATION_MS,
    ensureAmbientDir,
    getFreeDiskMB,
    moveRecordingToSegment,
} from './ambientRecorder';

export interface UseAmbientRecorder {
    status: AmbientStatus;
    elapsedMs: number;
    recording: AmbientRecording | null;
    start: () => Promise<void>;
    stop: () => Promise<AmbientRecording | null>;
    pause: () => Promise<void>;
    resume: () => Promise<void>;
    markStart: () => number;
    markEnd: (startMs: number) => { startMs: number; endMs: number };
}

export interface UseAmbientRecorderOptions {
    onMeter?: (sample: { timestampMs: number; db: number }) => void;
}

export function useAmbientRecorder(sessionId: string, options: UseAmbientRecorderOptions = {}): UseAmbientRecorder {
    const { onMeter } = options;
    const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
    const recorderState = useAudioRecorderState(recorder, 250);

    const [status, setStatus] = useState<AmbientStatus>('idle');
    const statusRef = useRef<AmbientStatus>('idle');
    const segmentsRef = useRef<AudioSegment[]>([]);
    const sequenceRef = useRef(0);
    const cumOffsetMsRef = useRef(0);
    const chunkStartedAtRef = useRef<number | null>(null);
    const recordingStartedAtRef = useRef<number | null>(null);
    const interruptedAtRef = useRef<number | null>(null);
    const rotationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [tickElapsed, setTickElapsed] = useState(0);

    const updateStatus = useCallback((nextStatus: AmbientStatus) => {
        statusRef.current = nextStatus;
        setStatus(nextStatus);
    }, []);

    useEffect(() => {
        statusRef.current = status;
    }, [status]);

    useEffect(() => {
        if (status !== 'recording') return;
        const timer = setInterval(() => setTickElapsed(Date.now()), 500);
        return () => clearInterval(timer);
    }, [status]);

    const getElapsedMs = useCallback(() => {
        const finalized = cumOffsetMsRef.current;
        const open = chunkStartedAtRef.current ? Date.now() - chunkStartedAtRef.current : 0;
        return finalized + (statusRef.current === 'recording' ? open : 0);
    }, []);

    useEffect(() => {
        if (status !== 'recording' || !onMeter) return;
        const metering = (recorderState as { metering?: number }).metering;
        if (typeof metering !== 'number' || !Number.isFinite(metering)) return;
        onMeter({ timestampMs: getElapsedMs(), db: metering });
    }, [getElapsedMs, onMeter, recorderState, status]);

    const elapsedMs = useMemo(() => {
        void tickElapsed;
        return getElapsedMs();
    }, [getElapsedMs, tickElapsed]);

    const buildRecordingSnapshot = useCallback((nextStatus: AmbientStatus): AmbientRecording | null => {
        if (!recordingStartedAtRef.current) return null;
        return {
            startedAt: recordingStartedAtRef.current,
            totalDurationMs: cumOffsetMsRef.current,
            segments: [...segmentsRef.current],
            status: nextStatus,
            interruptedAt: interruptedAtRef.current ?? undefined,
        };
    }, []);

    const finalizeCurrentChunk = useCallback(async (): Promise<void> => {
        const startedAt = chunkStartedAtRef.current;
        if (!startedAt) return;

        try {
            await recorder.stop();
        } catch (error) {
            console.warn('ambient: recorder.stop threw', error);
        }

        const fromUri = recorder.uri;
        chunkStartedAtRef.current = null;
        if (!fromUri) return;

        const sequenceIndex = sequenceRef.current;
        try {
            const finalUri = await moveRecordingToSegment(fromUri, sessionId, sequenceIndex);
            const durationMs = Date.now() - startedAt;
            const segment: AudioSegment = {
                id: `seg-${sequenceIndex}`,
                uri: finalUri,
                startedAt,
                startOffsetMs: cumOffsetMsRef.current,
                durationMs,
                sequenceIndex,
            };
            segmentsRef.current = [...segmentsRef.current, segment];
            sequenceRef.current = sequenceIndex + 1;
            cumOffsetMsRef.current += durationMs;
        } catch (error) {
            console.warn('ambient: failed to persist segment', error);
        }
    }, [recorder, sessionId]);

    const startNewChunk = useCallback(async (): Promise<void> => {
        await ensureAmbientDir(sessionId);
        await recorder.prepareToRecordAsync();
        recorder.record();
        chunkStartedAtRef.current = Date.now();
    }, [recorder, sessionId]);

    const clearRotationTimer = useCallback(() => {
        if (rotationTimerRef.current) {
            clearTimeout(rotationTimerRef.current);
            rotationTimerRef.current = null;
        }
    }, []);

    const scheduleRotation = useCallback(() => {
        clearRotationTimer();
        rotationTimerRef.current = setTimeout(async () => {
            if (statusRef.current !== 'recording') return;

            const free = await getFreeDiskMB();
            if (free < LOW_DISK_THRESHOLD_MB) {
                await finalizeCurrentChunk();
                updateStatus('stopped');
                Alert.alert(
                    'Storage low',
                    `Ambient stopped at ${Math.round(cumOffsetMsRef.current / 1000)}s. Free disk is under ${LOW_DISK_THRESHOLD_MB} MB.`,
                );
                return;
            }

            await finalizeCurrentChunk();
            if (statusRef.current !== 'recording') return;
            await startNewChunk();
            scheduleRotation();
        }, ROTATION_MS);
    }, [clearRotationTimer, finalizeCurrentChunk, startNewChunk, updateStatus]);

    const start = useCallback(async () => {
        if (statusRef.current === 'recording') return;

        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) {
            Alert.alert('Microphone permission required', 'Enable mic access in Settings to record ambient audio.');
            return;
        }

        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        const free = await getFreeDiskMB();
        if (free < LOW_DISK_THRESHOLD_MB) {
            Alert.alert('Storage low', `Free up at least ${LOW_DISK_THRESHOLD_MB} MB before starting ambient capture.`);
            return;
        }

        if (!recordingStartedAtRef.current) {
            recordingStartedAtRef.current = Date.now();
        }
        interruptedAtRef.current = null;

        try {
            await startNewChunk();
            updateStatus('recording');
            scheduleRotation();
        } catch (error) {
            console.error('ambient: failed to start', error);
            Alert.alert('Could not start ambient recording', error instanceof Error ? error.message : 'Unknown error');
        }
    }, [scheduleRotation, startNewChunk, updateStatus]);

    const stop = useCallback(async (): Promise<AmbientRecording | null> => {
        clearRotationTimer();
        if (statusRef.current === 'recording') {
            await finalizeCurrentChunk();
        }
        updateStatus('stopped');
        return buildRecordingSnapshot('stopped');
    }, [buildRecordingSnapshot, clearRotationTimer, finalizeCurrentChunk, updateStatus]);

    const pause = useCallback(async () => {
        if (statusRef.current !== 'recording') return;
        clearRotationTimer();
        await finalizeCurrentChunk();
        interruptedAtRef.current = Date.now();
        updateStatus('interrupted');
    }, [clearRotationTimer, finalizeCurrentChunk, updateStatus]);

    const resume = useCallback(async () => {
        if (statusRef.current !== 'interrupted') return;
        try {
            await startNewChunk();
            interruptedAtRef.current = null;
            updateStatus('recording');
            scheduleRotation();
        } catch (error) {
            console.error('ambient: failed to resume', error);
            Alert.alert('Could not resume ambient recording', error instanceof Error ? error.message : 'Unknown error');
        }
    }, [scheduleRotation, startNewChunk, updateStatus]);

    const markStart = useCallback((): number => getElapsedMs(), [getElapsedMs]);

    const markEnd = useCallback((startMs: number) => {
        const endMs = getElapsedMs();
        return { startMs, endMs: Math.max(endMs, startMs + 1) };
    }, [getElapsedMs]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (next: AppStateStatus) => {
            if ((next === 'inactive' || next === 'background') && statusRef.current === 'recording') {
                void pause();
            }
        });
        return () => subscription.remove();
    }, [pause]);

    useEffect(() => {
        return () => {
            clearRotationTimer();
            if (chunkStartedAtRef.current) {
                try {
                    recorder.stop();
                } catch {
                    // Best-effort cleanup during unmount.
                }
            }
        };
    }, [clearRotationTimer, recorder]);

    const recording = useMemo(() => {
        const snapshot = buildRecordingSnapshot(status);
        if (!snapshot) return null;
        return { ...snapshot, totalDurationMs: elapsedMs };
    }, [buildRecordingSnapshot, elapsedMs, status]);

    return {
        status,
        elapsedMs,
        recording,
        start,
        stop,
        pause,
        resume,
        markStart,
        markEnd,
    };
}
