import { useAudioRecorder, useAudioRecorderState, useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, Mic, Type, PlayCircle, PauseCircle } from 'lucide-react-native';
import React, { useEffect, useState, useRef } from 'react';
import { Alert, Image, ScrollView, StyleSheet, TextInput, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import {
    AudioEntry,
    getProjectById,
    MediaEntry,
    NoteEntry,
    Project,
    saveEntry,
    saveSession,
    Session, SessionEntry
} from '../../src/store/storage';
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

function createWaveHeights(seed: string, count: number, minHeight: number, range: number): number[] {
    const heights: number[] = [];
    let value = 0;

    for (let i = 0; i < seed.length; i += 1) {
        value = (value * 31 + seed.charCodeAt(i)) % 9973;
    }

    for (let i = 0; i < count; i += 1) {
        value = (value * 37 + 17) % 9973;
        heights.push(minHeight + (value % range));
    }

    return heights;
}

function formatRecordingTime(durationMillis: number): string {
    const totalSeconds = Math.floor(durationMillis / 1000);
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

export default function SessionCaptureScreen() {
    const { projectId } = useLocalSearchParams<{ projectId: string }>();
    const { colors, settings } = useAppTheme();
    const styles = createStyles(colors);

    const [project, setProject] = useState<Project | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);
    const hasSavedSessionRef = useRef(false);

    // Note State
    const [isAddingNote, setIsAddingNote] = useState(false);
    const [noteText, setNoteText] = useState('');

    // Audio recording (works in Expo Go)
    const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
    const recorderState = useAudioRecorderState(audioRecorder, 150);
    // Audio playback for timeline entries
    const [playingEntryId, setPlayingEntryId] = useState<string | null>(null);
    const audioPlayer = useAudioPlayer();
    const audioStatus = useAudioPlayerStatus(audioPlayer);
    const isRecording = recorderState.isRecording;

    const handlePlayAudio = (entry: AudioEntry) => {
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

    // Speech recognition transcript (only when native module is available)
    const transcriptRef = useRef('');
    const usingSpeechRef = useRef(false);

    // Subscribe to speech recognition events when the native module is available
    useEffect(() => {
        if (!SpeechModule) return;

        const resultSub = SpeechModule.addListener('result', (event: any) => {
            const text = event.results?.[0]?.transcript ?? '';
            if (event.isFinal) {
                transcriptRef.current = transcriptRef.current
                    ? `${transcriptRef.current} ${text}`
                    : text;
            }
        });

        const errorSub = SpeechModule.addListener('error', (event: any) => {
            console.warn('Speech recognition error:', event.error, event.message);
            usingSpeechRef.current = false;
        });

        return () => {
            resultSub.remove?.();
            errorSub.remove?.();
        };
    }, []);

    useEffect(() => {
        async function init() {
            if (!projectId) return;
            const p = await getProjectById(projectId);
            if (p) setProject(p);

            // Create session metadata in memory
            const newSession: Session = {
                id: `s-${Date.now()}`,
                projectId: projectId,
                title: `Session ${new Date().toLocaleDateString()}`,
                createdAt: Date.now(),
            };
            setSession(newSession);
        }
        init();
    }, [projectId]);

    const addEntry = async (entry: SessionEntry) => {
        if (!hasSavedSessionRef.current && session) {
            await saveSession(session);
            hasSavedSessionRef.current = true;
        }
        await saveEntry(entry);
        setEntries(prev => [...prev, entry]);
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

        if (!session || !project) {
            return 0;
        }

        const frameTimes = rawTimes.map((time, index) => {
            const clampedTime = Math.max(0, Math.min(Math.round(time), Math.max(safeDurationMs - 100, 0)));
            return clampedTime + index;
        });

        for (let i = 0; i < frameTimes.length; i += 1) {
            try {
                const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(uri, {
                    time: frameTimes[i],
                });
                await addEntry({
                    id: `e-${Date.now()}-frame-${i + 1}`,
                    sessionId: session.id,
                    projectId: project.id,
                    type: 'photo',
                    uri: thumbUri,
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
        if (asset.type === 'video') {
            try {
                const result = await VideoThumbnails.getThumbnailAsync(asset.uri, { time: 0 });
                thumbUri = result.uri;
            } catch (e) {
                console.warn('Could not generate full video thumbnail', e);
            }
        }

        const entry: MediaEntry = {
            id: `e-${Date.now()}`,
            sessionId: session!.id,
            projectId: project!.id,
            type: asset.type === 'video' ? 'video' : 'photo',
            uri: asset.uri,
            thumbnailUri: thumbUri,
            timestamp: Date.now(),
            label,
        };
        await addEntry(entry);
    };

    const handleToggleRecording = async () => {
        if (isRecording) {
            // Stop audio recorder
            try {
                audioRecorder.stop();
                // Stop speech recognition if it was running
                if (usingSpeechRef.current && SpeechModule) {
                    SpeechModule.stop();
                    usingSpeechRef.current = false;
                }

                const uri = audioRecorder.uri;
                if (uri) {
                    const transcript = transcriptRef.current.trim();
                    const entry: AudioEntry = {
                        id: `e-${Date.now()}`,
                        sessionId: session!.id,
                        projectId: project!.id,
                        type: 'audio',
                        uri,
                        timestamp: Date.now(),
                        label: 'Voice Note',
                        transcript: transcript || undefined,
                    };
                    await addEntry(entry);
                    transcriptRef.current = '';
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
        const entry: NoteEntry = {
            id: `e-${Date.now()}`,
            sessionId: session!.id,
            projectId: project!.id,
            type: 'note',
            text: noteText,
            timestamp: Date.now(),
        };
        await addEntry(entry);
        setNoteText('');
        setIsAddingNote(false);
    };

    if (!project || !session) return null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.back()} style={{ paddingHorizontal: 0 }} />
                <View>
                    <Typography variant="h3">Documentation Session</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>{project.name}</Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {/* Active Capture Area */}
                {/* 2x2 Capture Area */}
                <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', marginBottom: spacing.md }}>
                    <TouchableOpacity style={styles.captureSquare} onPress={() => handleCaptureMedia('photo')} activeOpacity={0.8}>
                        <View style={styles.iconCircle}>
                            <Camera size={28} color={colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">Photo</Typography>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.captureSquare} onPress={() => handleCaptureMedia('video')} activeOpacity={0.8}>
                        <View style={styles.iconCircle}>
                            <Camera size={28} color={colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">Video</Typography>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.captureSquare, isRecording && styles.captureSquareRecording]}
                        onPress={handleToggleRecording}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.iconCircle, isRecording && styles.iconCircleRecording]}>
                            <Mic size={28} color={isRecording ? colors.danger : colors.primary} />
                        </View>
                        <Typography variant="body2" weight="600">{isRecording ? 'Stop Audio' : 'Audio Note'}</Typography>
                        {isRecording ? (
                            <View style={styles.recordingBadge}>
                                <View style={styles.recordingDot} />
                                <Typography variant="caption" weight="600" color={colors.danger}>
                                    {`Recording ${formatRecordingTime(recorderState.durationMillis)}`}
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

                {entries.map((entry, index) => (
                    <View key={entry.id} style={styles.timelineItem}>
                        <View style={styles.timelineLine} />
                        <View style={[styles.timelineDot, entry.type === 'note' && { backgroundColor: colors.accent }]} />
                        
                        <Card style={[styles.entryCard, entry.type === 'note' && { backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1 }]} noPadding>
                            <View style={[styles.entryHeader, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                                <Typography variant="h3">{entry.label || 'Timestamp'}</Typography>
                                <Typography variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {entry.type.toUpperCase()}
                                </Typography>
                            </View>

                            <View style={styles.entryBody}>
                                {entry.type === 'note' && <Typography variant="body1">{(entry as NoteEntry).text}</Typography>}
                                {(entry.type === 'photo' || entry.type === 'video') && (
                                    <View>
                                        <Image 
                                            source={{ uri: (entry as MediaEntry).thumbnailUri || (entry as MediaEntry).uri }} 
                                            style={styles.imagePreview} 
                                        />
                                    </View>
                                )}
                                {entry.type === 'audio' && (
                                    <View>
                                        {(entry as AudioEntry).transcript ? (
                                            <Typography variant="body2" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
                                                {(entry as AudioEntry).transcript}
                                            </Typography>
                                        ) : null}
                                        <TouchableOpacity onPress={() => handlePlayAudio(entry as AudioEntry)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                                            {playingEntryId === entry.id && audioStatus.playing
                                                ? <PauseCircle size={28} color={colors.primary} />
                                                : <PlayCircle size={28} color={colors.primary} />
                                            }
                                            <View style={{ flexDirection: 'row', flex: 1, height: 24, alignItems: 'center', justifyContent: 'space-between' }}>
                                                {createWaveHeights(entry.id, 20, 8, 16).map((height, i) => (
                                                    <View
                                                        key={i}
                                                        style={{
                                                            width: 4,
                                                            borderRadius: 2,
                                                            backgroundColor: colors.primary,
                                                            opacity: playingEntryId === entry.id && audioStatus.playing ? 0.95 : 0.3,
                                                            height,
                                                        }}
                                                    />
                                                ))}
                                            </View>
                                        </TouchableOpacity>
                                    </View>
                                )}
                            </View>
                        </Card>
                    </View>
                ))}

                {entries.length > 0 && (
                    <Button
                        title="Finish Session"
                        variant="primary"
                        style={{ marginTop: spacing.xl }}
                        onPress={() => router.replace(`/session/${session.id}`)}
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
        entryHeader: {
            padding: spacing.md, paddingBottom: spacing.xs,
            borderBottomWidth: 1, borderBottomColor: colors.border
        },
        entryBody: { padding: spacing.md },
        imagePreview: { width: '100%', height: 200, borderRadius: radius.md, marginTop: spacing.xs, backgroundColor: colors.secondary },
    });
