import { useAudioRecorder, useAudioRecorderState, useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, Mic, PauseCircle, PlayCircle, Type, Video } from 'lucide-react-native';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Alert, Image, ScrollView, StyleSheet, TextInput, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { enqueueSummary, hasGeneratableContent } from '../../src/api/summaryQueue';
import { appendCandidateMoments, flushPreScore, schedulePreScore, stopPreScore, subscribeToScoreUpdates, getLiveCandidateMoments } from '../../src/api/momentScoringQueue';
import { fetchBackendConfig } from '../../src/api/health';
import { createKeywordSpotter, KeywordSpotter } from '../../src/capture/keywordSpotter';
import { createEntryMoment, createVadMoment, mergeOverlap } from '../../src/capture/momentBus';
import { useAmbientRecorder } from '../../src/capture/useAmbientRecorder';
import { createVadDetector } from '../../src/capture/vadDetector';
import { AmbientSlicePlayer } from '../../src/components/AmbientSlicePlayer';
import { AmbientStatusPill } from '../../src/components/AmbientStatusPill';
import { LiveInsightsPanel } from '../../src/components/LiveInsightsPanel';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import {
    AudioEntry,
    CandidateMoment,
    CaptureDraft,
    DraftSessionEntry,
    defaultTemplates,
    finalizeCaptureDraft,
    getEntriesForSession,
    getProjectById,
    Project,
    deleteAmbientRecording,
    saveAmbientRecording,
    saveCaptureDraft,
    Session,
    SessionEntry,
    updateEntryTranscript,
} from '../../src/store/storage';
import { persistCapturedMediaFile } from '../../src/store/mediaPersistence';
import { radius, spacing } from '../../src/styles/theme';

type SpeechRecognitionModule = {
    addListener: (eventName: string, listener: (event: any) => void) => { remove?: () => void };
    requestPermissionsAsync: () => Promise<{ granted: boolean }>;
    start: (options: Record<string, unknown>) => void;
    stop: () => void;
};

const loadSpeechModule = (): SpeechRecognitionModule | null => {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-speech-recognition').ExpoSpeechRecognitionModule;
    } catch {
        return null;
    }
};

const SpeechModule = loadSpeechModule();

function formatRecordingTime(durationMillis: number): string {
    const totalSeconds = Math.floor(durationMillis / 1000);
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

function newMomentId(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function SessionCaptureScreen() {
    const { projectId } = useLocalSearchParams<{ projectId: string }>();
    const { colors, settings } = useAppTheme();
    const styles = createStyles(colors);

    const [project, setProject] = useState<Project | null>(null);
    const [entries, setEntries] = useState<DraftSessionEntry[]>([]);
    const [draftCreatedAt] = useState(() => Date.now());
    const [draftTitle] = useState(() => `Session ${new Date().toLocaleDateString()}`);
    const draftSessionId = `draft-${draftCreatedAt}`;
    const candidateMomentsRef = useRef<CandidateMoment[]>([]);
    const keywordSpotterRef = useRef<KeywordSpotter | null>(null);
    const vadDetectorRef = useRef(createVadDetector());
    const latestMeterDbRef = useRef<number | undefined>(undefined);
    const continuousTranscriptRef = useRef('');

    // Note State
    const [isAddingNote, setIsAddingNote] = useState(false);
    const [noteText, setNoteText] = useState('');
    const [speechCycle, setSpeechCycle] = useState(0);
    const [continuousSttEnabled, setContinuousSttEnabled] = useState(false);
    const [runningTranscript, setRunningTranscript] = useState('');

    // Audio recording (works in Expo Go)
    const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
    const recorderState = useAudioRecorderState(audioRecorder, 150);
    const recordCandidate = useCallback((moment: CandidateMoment) => {
        candidateMomentsRef.current = mergeOverlap(candidateMomentsRef.current, [moment]);
        void appendCandidateMoments(draftSessionId, candidateMomentsRef.current);
        if (settings.aiEnabled) {
            schedulePreScore(draftSessionId);
        }
    }, [draftSessionId, settings.aiEnabled]);
    const handleAmbientMeter = useCallback((sample: { timestampMs: number; db: number }) => {
        if (!settings.aiEnabled) return;
        latestMeterDbRef.current = sample.db;
        vadDetectorRef.current.feed(sample.timestampMs, sample.db, burst => {
            const text = continuousTranscriptRef.current.slice(-500).trim() || undefined;
            recordCandidate({
                ...createVadMoment(burst, Date.now(), latestMeterDbRef.current),
                id: newMomentId('m'),
                text,
            });
        });
    }, [recordCandidate, settings.aiEnabled]);
    const ambient = useAmbientRecorder(draftSessionId, { onMeter: handleAmbientMeter });
    // Audio playback for timeline entries
    const [playingEntryId, setPlayingEntryId] = useState<string | null>(null);
    const audioPlayer = useAudioPlayer();
    const audioStatus = useAudioPlayerStatus(audioPlayer);
    const isRecording = recorderState.isRecording;

    const handlePlayAudio = (entry: Extract<DraftSessionEntry, { type: 'audio' }>) => {
        if (!entry.uri) return;
        if (playingEntryId === entry.id) {
            if (audioStatus.playing) {
                audioPlayer.pause();
            } else {
                audioPlayer.play();
            }
        } else {
            audioPlayer.replace({ uri: entry.uri });
            audioPlayer.play();
            setPlayingEntryId(entry.id);
        }
    };

    useEffect(() => {
        if (audioStatus.didJustFinish) {
            setPlayingEntryId(null);
        }
    }, [audioStatus.didJustFinish]);

    useEffect(() => {
        const unsubscribe = subscribeToScoreUpdates(updatedId => {
            if (updatedId !== draftSessionId) return;
            candidateMomentsRef.current = getLiveCandidateMoments(draftSessionId);
        });
        return unsubscribe;
    }, [draftSessionId]);

    useEffect(() => {
        if (!settings.aiEnabled) {
            keywordSpotterRef.current = null;
            setContinuousSttEnabled(false);
            vadDetectorRef.current.reset();
            stopPreScore(draftSessionId);
            return;
        }

        let cancelled = false;
        void fetchBackendConfig()
            .then(config => {
                if (cancelled) return;
                keywordSpotterRef.current = createKeywordSpotter(config.triggers.keywords);
                setContinuousSttEnabled(config.features.continuousTranscription);
            })
            .catch(() => {
                if (!cancelled) {
                    keywordSpotterRef.current = createKeywordSpotter([
                        'important',
                        'key',
                        'decision',
                        'broken',
                        'result',
                        'problem',
                        'remember',
                        'the main thing',
                    ]);
                    setContinuousSttEnabled(true);
                }
            });

        return () => {
            cancelled = true;
            stopPreScore(draftSessionId);
        };
    }, [draftSessionId, settings.aiEnabled]);

    // Speech recognition transcript (only when native module is available)
    const transcriptRef = useRef('');
    const finalEventResolverRef = useRef<((text: string) => void) | null>(null);
    const usingSpeechRef = useRef(false);
    const markedStartRef = useRef<number | null>(null);

    const awaitFinalSpeech = useCallback((timeoutMs = 1500): Promise<string> => {
        return new Promise(resolve => {
            const timer = setTimeout(() => {
                finalEventResolverRef.current = null;
                resolve('');
            }, timeoutMs);
            finalEventResolverRef.current = (text: string) => {
                clearTimeout(timer);
                finalEventResolverRef.current = null;
                resolve(text);
            };
        });
    }, []);

    useEffect(() => {
        if (!settings.aiEnabled || !continuousSttEnabled || !SpeechModule || ambient.status !== 'recording') return;
        if (usingSpeechRef.current) return;

        let cancelled = false;
        void (async () => {
            try {
                const speechPerm = await SpeechModule.requestPermissionsAsync();
                if (!cancelled && speechPerm.granted && !usingSpeechRef.current) {
                    SpeechModule.start({
                        lang: 'en-US',
                        interimResults: true,
                        continuous: true,
                        addsPunctuation: true,
                    });
                    usingSpeechRef.current = true;
                }
            } catch {
                // Continuous STT is optional; ambient recording should continue.
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [ambient.status, continuousSttEnabled, settings.aiEnabled, speechCycle]);

    useEffect(() => {
        if (ambient.status === 'recording') return;
        if (markedStartRef.current != null) {
            markedStartRef.current = null;
            if (usingSpeechRef.current && SpeechModule) {
                try { SpeechModule.stop(); } catch { /* ignore */ }
                usingSpeechRef.current = false;
            }
            transcriptRef.current = '';
        }
    }, [ambient.status]);

    // Subscribe to speech recognition events when the native module is available
    useEffect(() => {
        if (!SpeechModule) return;

        const resultSub = SpeechModule.addListener('result', (event: any) => {
            const text = event.results?.[0]?.transcript ?? '';
            if (!event.isFinal || !text.trim()) return;

            const inSliceMark = markedStartRef.current != null;
            const ambientOn = settings.aiEnabled && ambient.status === 'recording';
            const legacyRecorderOn = !ambientOn && isRecording;

            if (inSliceMark || legacyRecorderOn) {
                transcriptRef.current = transcriptRef.current
                    ? `${transcriptRef.current} ${text}`
                    : text;
            }

            if (finalEventResolverRef.current) {
                finalEventResolverRef.current(text);
            }

            if (!ambientOn) return;

            continuousTranscriptRef.current = `${continuousTranscriptRef.current} ${text}`.slice(-2000);
            setRunningTranscript(continuousTranscriptRef.current);
            keywordSpotterRef.current?.feed(text, ambient.elapsedMs, hit => {
                const recentTail = continuousTranscriptRef.current.slice(-300);
                const enrichedText = `${recentTail} ${hit.text}`.trim();
                recordCandidate({
                    id: newMomentId('m'),
                    kind: 'keyword_hit',
                    detectedAt: Date.now(),
                    startMs: Math.max(0, ambient.elapsedMs - 5000),
                    endMs: ambient.elapsedMs + 5000,
                    keywordsHit: hit.keywordsHit,
                    text: enrichedText,
                });
            });
        });

        const errorSub = SpeechModule.addListener('error', (event: any) => {
            console.warn('Speech recognition error:', event.error, event.message);
            usingSpeechRef.current = false;
        });

        return () => {
            resultSub.remove?.();
            errorSub.remove?.();
        };
    }, [ambient.elapsedMs, ambient.status, isRecording, recordCandidate, settings.aiEnabled]);

    useEffect(() => {
        async function init() {
            if (!projectId) {
                setProject(null);
                return;
            }

            const p = await getProjectById(projectId);
            if (p) {
                setProject(p);
            }
        }
        init();
    }, [projectId]);

    const addEntry = async (entry: DraftSessionEntry) => {
        setEntries(prev => [...prev, entry]);
        if (settings.aiEnabled) {
            recordCandidate(createEntryMoment(entry as SessionEntry));
        }
    };

    const handleVideoFrameSave = async (asset: ImagePicker.ImagePickerAsset) => {
        const createdFrameCount = await processVideoFrames(asset.uri, asset.duration || 5000);

        if (createdFrameCount > 0) {
            Alert.alert('Frames Saved', `${createdFrameCount} frames were added to the session.`);
            return;
        }

        Alert.alert('Frame Extraction Failed', 'Could not extract frames from this video, so the full video will be saved instead.');
        await saveFullMedia(asset, 'Video Capture');
    };

    const handleCaptureMedia = async (mode: 'photo' | 'video') => {
        const permissionResult = await ImagePicker.requestCameraPermissionsAsync();

        if (permissionResult.granted === false) {
            Alert.alert('Permission to access camera is required!');
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: mode === 'photo' ? ['images'] : ['videos'],
            quality: 0.5,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];

            if (asset.type === 'video') {
                const preference = settings?.videoPreference || 'ASK_EVERY_TIME';
                
                if (preference === 'ASK_EVERY_TIME') {
                    Alert.alert(
                        'Video Capture',
                        'How do you want to save this video?',
                        [
                            { text: 'Keep 5 Frames', onPress: () => void handleVideoFrameSave(asset) },
                            { text: 'Save Full Video', onPress: () => saveFullMedia(asset, 'Video Capture') }
                        ]
                    );
                } else if (preference === 'EXTRACT_FRAMES') {
                    await handleVideoFrameSave(asset);
                } else {
                    await saveFullMedia(asset, 'Video Capture');
                }
            } else {
                await saveFullMedia(asset, 'Photo Capture');
            }
        }
    };

    const processVideoFrames = async (uri: string, durationMs: number) => {
        const safeDurationMs = Math.max(durationMs, 1000);
        const rawTimes = [
            safeDurationMs * 0.1,
            safeDurationMs * 0.3,
            safeDurationMs * 0.5,
            safeDurationMs * 0.7,
            safeDurationMs * 0.9,
        ];
        let createdFrameCount = 0;

        const frameTimes = rawTimes.map((time, index) => {
            const clampedTime = Math.max(0, Math.min(Math.round(time), Math.max(safeDurationMs - 100, 0)));
            return clampedTime + index;
        });

        for (let i = 0; i < frameTimes.length; i += 1) {
            try {
                const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(uri, {
                    time: frameTimes[i],
                });
                const persistentThumbUri = await persistCapturedMediaFile(thumbUri, 'video-frame', '.jpg');
                await addEntry({
                    id: `e-${Date.now()}-frame-${i + 1}`,
                    type: 'photo',
                    uri: persistentThumbUri,
                    timestamp: Date.now() + i,
                    label: `Frame ${i + 1}/5`,
                });
                createdFrameCount += 1;
            } catch (e) {
                console.warn('Skipping frame generation for MS', frameTimes[i], e);
            }
        }

        return createdFrameCount;
    };

    const saveFullMedia = async (asset: ImagePicker.ImagePickerAsset, label: string) => {
        let thumbUri = undefined;
        const mediaType = asset.type === 'video' ? 'video' : 'photo';
        const persistentUri = await persistCapturedMediaFile(
            asset.uri,
            mediaType,
            mediaType === 'video' ? '.mp4' : '.jpg',
        );

        if (asset.type === 'video') {
            try {
                const result = await VideoThumbnails.getThumbnailAsync(asset.uri, { time: 0 });
                thumbUri = await persistCapturedMediaFile(result.uri, 'video-thumbnail', '.jpg');
            } catch (e) {
                console.warn('Could not generate full video thumbnail', e);
            }
        }

        const entry: DraftSessionEntry = {
            id: `e-${Date.now()}`,
            type: mediaType,
            uri: persistentUri,
            thumbnailUri: thumbUri,
            durationMs: asset.duration ?? undefined,
            timestamp: Date.now(),
            label,
        };
        await addEntry(entry);
    };

    const finishAmbientSlice = async (): Promise<DraftSessionEntry | null> => {
        if (markedStartRef.current == null) return null;

        const startMs = markedStartRef.current;
        markedStartRef.current = null;
        const { endMs } = ambient.markEnd(startMs);

        if (usingSpeechRef.current && SpeechModule) {
            SpeechModule.stop();
            usingSpeechRef.current = false;
            setSpeechCycle(value => value + 1);
        }

        const transcript = transcriptRef.current.trim();
        const entry: DraftSessionEntry = {
            id: `e-${Date.now()}`,
            type: 'audio',
            timestamp: Date.now(),
            label: 'Voice Note',
            transcript: transcript || undefined,
            ambientSegmentRef: { startMs, endMs },
        };
        await addEntry(entry);
        transcriptRef.current = '';
        return entry;
    };

    const handleStopAmbient = async () => {
        await finishAmbientSlice();
        await ambient.stop();
    };

    const handleToggleRecording = async () => {
        if (ambient.status === 'recording') {
            if (markedStartRef.current == null) {
                transcriptRef.current = '';
                if (SpeechModule) {
                    try {
                        const speechPerm = await SpeechModule.requestPermissionsAsync();
                        if (speechPerm.granted) {
                            SpeechModule.start({
                                lang: 'en-US',
                                interimResults: true,
                                continuous: true,
                                addsPunctuation: true,
                            });
                            usingSpeechRef.current = true;
                        }
                    } catch {
                        // Speech unavailable; the ambient slice still records.
                    }
                }
                markedStartRef.current = ambient.markStart();
                return;
            }

            await finishAmbientSlice();
            return;
        }

        if (isRecording) {
            // Stop audio recorder
            try {
                await audioRecorder.stop();
                // Stop speech recognition if it was running
                if (usingSpeechRef.current && SpeechModule) {
                    SpeechModule.stop();
                    usingSpeechRef.current = false;
                }

                const uri = audioRecorder.uri;
                if (uri) {
                    const persistentUri = await persistCapturedMediaFile(uri, 'audio-note', '.m4a');
                    const aiEnabled = settings.aiEnabled;
                    const deepgramAvailable = aiEnabled;
                    let eagerTranscript = transcriptRef.current.trim();
                    if (!deepgramAvailable && SpeechModule) {
                        const last = await awaitFinalSpeech(1500);
                        if (last && !eagerTranscript.endsWith(last)) {
                            eagerTranscript = eagerTranscript ? `${eagerTranscript} ${last}` : last;
                        }
                    }
                    const entryId = `e-${Date.now()}`;
                    const entry: DraftSessionEntry = {
                        id: entryId,
                        type: 'audio',
                        uri: persistentUri,
                        timestamp: Date.now(),
                        label: 'Voice Note',
                        transcript: eagerTranscript || undefined,
                        transcriptionStatus: deepgramAvailable ? 'pending' : undefined,
                    };
                    await addEntry(entry);
                    transcriptRef.current = '';

                    if (deepgramAvailable) {
                        void (async () => {
                            try {
                                const { transcribeAudio } = await import('../../src/api/transcribe');
                                const result = await transcribeAudio(persistentUri, 'audio/mp4');
                                await updateEntryTranscript(draftSessionId, entryId, result.transcript || '', 'complete');
                                setEntries(prev => prev.map(item => item.id === entryId && item.type === 'audio'
                                    ? { ...item, transcript: result.transcript || undefined, transcriptionStatus: 'complete' }
                                    : item));
                            } catch {
                                await updateEntryTranscript(draftSessionId, entryId, '', 'failed');
                                setEntries(prev => prev.map(item => item.id === entryId && item.type === 'audio'
                                    ? { ...item, transcriptionStatus: 'failed' }
                                    : item));
                            }
                        })();
                    }
                }
            } catch (err) {
                console.error('Failed to stop recording', err);
            }
        } else {
            // Start
            try {
                const permission = await requestRecordingPermissionsAsync();
                if (!permission.granted) {
                    Alert.alert('Error', 'Permission to access microphone is required!');
                    return;
                }

                await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

                transcriptRef.current = '';

                // Start speech recognition alongside audio recording if available
                if (SpeechModule) {
                    try {
                        const speechPerm = await SpeechModule.requestPermissionsAsync();
                        if (speechPerm.granted) {
                            SpeechModule.start({
                                lang: 'en-US',
                                interimResults: true,
                                continuous: true,
                                addsPunctuation: true,
                            });
                            usingSpeechRef.current = true;
                        }
                    } catch {
                        // Speech recognition unavailable — audio still records fine
                    }
                }

                await audioRecorder.prepareToRecordAsync();
                audioRecorder.record();
            } catch (err) {
                console.error('Failed to start recording', err);
                Alert.alert('Error', 'Could not start recording.');
            }
        }
    };

    const handleSaveNote = async () => {
        if (!noteText.trim()) return;
        const entry: DraftSessionEntry = {
            id: `e-${Date.now()}`,
            type: 'note',
            text: noteText,
            timestamp: Date.now(),
        };
        await addEntry(entry);
        setNoteText('');
        setIsAddingNote(false);
    };

    const startBackgroundSummary = (session: Session) => {
        if (!settings.aiEnabled || !defaultTemplates[0]) {
            return;
        }

        void (async () => {
            const savedEntries = await getEntriesForSession(session.id);
            if (!hasGeneratableContent(savedEntries)) {
                return;
            }
            await enqueueSummary({
                session,
                entries: savedEntries,
                template: defaultTemplates[0],
            });
        })().catch(error => {
            console.warn('Background summary request failed', error);
        });
    };

    const handleFinishSession = async () => {
        let ambientSnapshot = ambient.recording;
        let entriesForDraft = entries;
        if (ambient.status === 'recording' || ambient.status === 'interrupted') {
            const closedSlice = await finishAmbientSlice();
            if (closedSlice) {
                entriesForDraft = [...entries, closedSlice];
            }
            ambientSnapshot = await ambient.stop();
        }

        const draft: CaptureDraft = {
            title: draftTitle,
            createdAt: draftCreatedAt,
            projectId: project?.id,
            entries: entriesForDraft,
            ambientRecording: ambientSnapshot ?? undefined,
            candidateMoments: candidateMomentsRef.current,
        };

        if (projectId) {
            const session = await finalizeCaptureDraft(draft, projectId);
            if (ambientSnapshot) {
                await saveAmbientRecording(session.id, ambientSnapshot);
            }
            await flushPreScore(session.id).catch(error => {
                console.warn('Pre-score flush failed', error);
            });
            startBackgroundSummary(session);
            router.replace(`/session/${session.id}` as any);
            return;
        }

        await saveCaptureDraft(draft);
        router.push('/session/assign' as any);
    };

    const handleBack = async () => {
        let ambientSnapshot = ambient.recording;
        if (ambient.status === 'recording' || ambient.status === 'interrupted') {
            ambientSnapshot = await ambient.stop();
        }
        await deleteAmbientRecording(ambientSnapshot ?? undefined);
        router.back();
    };

    const isMarkingAmbientNote = ambient.status === 'recording' && markedStartRef.current != null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => void handleBack()} style={{ paddingHorizontal: 0 }} />
                <View>
                    <Typography variant="h3">Documentation Session</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        {project ? project.name : 'Choose the project when you finish'}
                    </Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {/* Active Capture Area */}
                {/* 2x2 Capture Area */}
                <AmbientStatusPill
                    status={ambient.status}
                    elapsedMs={ambient.elapsedMs}
                    onStart={() => void ambient.start()}
                    onStop={() => void handleStopAmbient()}
                    onResume={() => void ambient.resume()}
                />

                <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', marginBottom: spacing.md }}>
                    <TouchableOpacity style={styles.captureSquare} onPress={() => handleCaptureMedia('photo')} activeOpacity={0.8}>
                        <View style={styles.iconCircle}>
                            <Camera size={28} color={colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">Photo</Typography>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.captureSquare} onPress={() => handleCaptureMedia('video')} activeOpacity={0.8}>
                        <View style={styles.iconCircle}>
                            <Video size={28} color={colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">Video</Typography>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.captureSquare, (isRecording || isMarkingAmbientNote) && styles.captureSquareRecording]}
                        onPress={handleToggleRecording}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.iconCircle, (isRecording || isMarkingAmbientNote) && styles.iconCircleRecording]}>
                            <Mic size={28} color={isRecording || isMarkingAmbientNote ? colors.danger : colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">
                            {isMarkingAmbientNote ? 'Stop Note' : isRecording ? 'Stop Audio' : 'Audio Note'}
                        </Typography>
                        {isRecording || isMarkingAmbientNote ? (
                            <View style={styles.recordingBadge}>
                                <View style={styles.recordingDot} />
                                <Typography variant="caption" weight="600" color={colors.danger}>
                                    {isMarkingAmbientNote ? 'Marking ambient slice' : `Recording ${formatRecordingTime(recorderState.durationMillis)}`}
                                </Typography>
                            </View>
                        ) : null}
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.captureSquare} onPress={() => setIsAddingNote(true)} activeOpacity={0.8}>
                        <View style={styles.iconCircle}>
                            <Type size={28} color={colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">Typed Note</Typography>
                    </TouchableOpacity>
                </View>

                {isAddingNote && (
                    <Card style={{ marginBottom: spacing.md, borderColor: colors.primary }}>
                        <TextInput
                            style={styles.input}
                            placeholder="Type observation here..."
                            value={noteText}
                            onChangeText={setNoteText}
                            multiline
                            autoFocus
                            placeholderTextColor={colors.textTertiary}
                        />
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.md }}>
                            <Button title="Cancel" variant="ghost" onPress={() => setIsAddingNote(false)} />
                            <Button title="Save Note" variant="primary" onPress={handleSaveNote} />
                        </View>
                    </Card>
                )}

                {/* Timeline */}
                <Typography variant="h3" style={{ marginTop: spacing.md, marginBottom: spacing.sm }}>Session Timeline ({entries.length})</Typography>

                {entries.map((entry) => (
                    <View key={entry.id} style={styles.timelineItem}>
                        <View style={styles.timelineLine} />
                        <View style={[styles.timelineDot, entry.type === 'note' && { backgroundColor: colors.accent }]} />

                        {entry.type === 'audio' && (
                            <Card style={[styles.entryCard, { backgroundColor: colors.card }]} noPadding>
                                <View style={styles.entryHeader}>
                                    <View style={[styles.timestampPill, { backgroundColor: colors.primary }]}>
                                        <Typography variant="caption" color="#FFF">
                                            {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Typography>
                                    </View>
                                </View>
                                <View style={styles.entryBody}>
                                    <Typography variant="body1" weight="600">{entry.label || 'Audio Note'}</Typography>
                                    <Typography variant="caption" color={colors.textSecondary}>Audio Transcript</Typography>
                                    {(entry as AudioEntry).transcript ? (
                                        <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs, fontStyle: 'italic' }}>
                                    {(entry as AudioEntry).transcript}
                                        </Typography>
                                    ) : null}
                                    {(entry as AudioEntry).ambientSegmentRef && ambient.recording ? (
                                        <AmbientSlicePlayer
                                            segments={ambient.recording.segments}
                                            startMs={(entry as AudioEntry).ambientSegmentRef!.startMs}
                                            endMs={(entry as AudioEntry).ambientSegmentRef!.endMs}
                                        />
                                    ) : (
                                        <TouchableOpacity
                                            onPress={() => handlePlayAudio(entry)}
                                            style={styles.waveformRow}
                                            activeOpacity={0.7}
                                        >
                                            {playingEntryId === entry.id && audioStatus.playing
                                                ? <PauseCircle size={26} color={colors.primary} />
                                                : <PlayCircle size={26} color={colors.primary} />
                                            }
                                            <View style={styles.waveformBars}>
                                                {[...Array(24)].map((_, i) => (
                                                    <View key={i} style={[styles.bar, {
                                                        height: 6 + (i * 3 % 14),
                                                        backgroundColor: colors.primary,
                                                        opacity: playingEntryId === entry.id && audioStatus.playing ? 0.8 : 0.35,
                                                    }]} />
                                                ))}
                                            </View>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </Card>
                        )}

                        {entry.type === 'note' && (
                            <Card style={[styles.entryCard, { backgroundColor: colors.noteCardBg, borderColor: colors.tagBg, borderWidth: 1 }]} noPadding>
                                <View style={styles.entryHeader}>
                                    <View style={[styles.timestampPill, { backgroundColor: colors.primary }]}>
                                        <Typography variant="caption" color="#FFF">
                                            {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Typography>
                                    </View>
                                </View>
                                <View style={styles.entryBody}>
                                    <Typography variant="body1" weight="600" color={colors.accent}>
                                        {entry.label || 'Typed Note'}
                                    </Typography>
                                    <Typography variant="body2" color={colors.accent} style={{ marginTop: spacing.xs }}>
                                        {entry.text}
                                    </Typography>
                                </View>
                            </Card>
                        )}

                        {(entry.type === 'photo' || entry.type === 'video') && (
                            <Card style={styles.entryCard} noPadding>
                                <View style={styles.entryHeader}>
                                    <View style={[styles.timestampPill, { backgroundColor: colors.primary }]}>
                                        <Typography variant="caption" color="#FFF">
                                            {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Typography>
                                    </View>
                                </View>
                                <View style={styles.entryBody}>
                                    <Image
                                        source={{ uri: entry.thumbnailUri || entry.uri }}
                                        style={styles.imagePreview}
                                    />
                                </View>
                            </Card>
                        )}
                    </View>
                ))}

                <LiveInsightsPanel
                    sessionId={draftSessionId}
                    entries={entries as unknown as SessionEntry[]}
                    runningTranscript={runningTranscript}
                    enabled={settings.aiEnabled}
                    projectId={project?.id}
                    title={draftTitle}
                    createdAt={draftCreatedAt}
                />

                {(entries.length > 0 || (ambient.recording?.segments.length ?? 0) > 0) && (
                    <Button
                        title="Finish Session"
                        variant="primary"
                        style={{ marginTop: spacing.xl }}
                        onPress={() => void handleFinishSession()}
                    />
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm,
            backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border,
        },
        container: { padding: spacing.md, gap: spacing.md },
        captureSquare: {
            width: '47%',
            aspectRatio: 1,
            backgroundColor: colors.card,
            borderRadius: radius.md,
            padding: spacing.md,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.05,
            shadowRadius: 4,
            elevation: 2,
        },
        captureSquareRecording: {
            borderWidth: 2,
            borderColor: colors.danger,
            backgroundColor: colors.card,
        },
        iconCircle: {
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: '#FEF3C7',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing.xs,
        },
        iconCircleRecording: {
            backgroundColor: '#FEE2E2',
        },
        recordingBadge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            marginTop: spacing.xs,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
            borderRadius: radius.full,
            backgroundColor: '#FEE2E2',
        },
        recordingDot: {
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.danger,
        },
        input: {
            minHeight: 80, textAlignVertical: 'top', color: colors.text,
            padding: spacing.sm, backgroundColor: colors.background, borderRadius: radius.sm, marginBottom: spacing.md
        },
        timelineItem: { flexDirection: 'row', marginBottom: spacing.md, position: 'relative' },
        timelineLine: {
            position: 'absolute', left: 7, top: 20, bottom: -spacing.md,
            width: 2, backgroundColor: colors.border, zIndex: 0
        },
        timelineDot: {
            width: 16, height: 16, borderRadius: 8, backgroundColor: colors.primary,
            marginTop: 20, marginRight: 12, zIndex: 1
        },
        entryCard: { flex: 1 },
        entryHeader: { padding: spacing.md, paddingBottom: spacing.xs },
        entryBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
        timestampPill: {
            alignSelf: 'flex-start',
            paddingHorizontal: spacing.sm,
            paddingVertical: 3,
            borderRadius: radius.full,
        },
        waveformRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginTop: spacing.sm,
        },
        waveformBars: {
            flexDirection: 'row',
            flex: 1,
            height: 24,
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        bar: { width: 3, borderRadius: 2 },
        imagePreview: { width: '100%', height: 180, borderRadius: radius.md, backgroundColor: colors.secondary },
    });
