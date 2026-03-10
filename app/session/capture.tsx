import { AudioModule, useAudioRecorder } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, Mic, Square, Type } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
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
import { colors, radius, spacing } from '../../src/styles/theme';

export default function SessionCaptureScreen() {
    const { projectId } = useLocalSearchParams<{ projectId: string }>();

    const [project, setProject] = useState<Project | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);

    // Note State
    const [isAddingNote, setIsAddingNote] = useState(false);
    const [noteText, setNoteText] = useState('');

    // Audio State
    const audioRecorder = useAudioRecorder(AudioModule.RecordingOptionsPresets.HIGH_QUALITY);

    useEffect(() => {
        async function init() {
            if (!projectId) return;
            const p = await getProjectById(projectId);
            if (p) setProject(p);

            // Create session on init
            const newSession: Session = {
                id: `s-${Date.now()}`,
                projectId: projectId,
                title: `Session ${new Date().toLocaleDateString()}`,
                createdAt: Date.now(),
            };
            await saveSession(newSession);
            setSession(newSession);
        }
        init();
    }, [projectId]);

    const addEntry = async (entry: SessionEntry) => {
        await saveEntry(entry);
        setEntries(prev => [...prev, entry]);
    };

    const handlePickImage = async () => {
        const permissionResult = await ImagePicker.requestCameraPermissionsAsync();

        if (permissionResult.granted === false) {
            Alert.alert('Permission to access camera is required!');
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ['images', 'videos'],
            quality: 0.5,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];
            const entry: MediaEntry = {
                id: `e-${Date.now()}`,
                sessionId: session!.id,
                projectId: project!.id,
                type: asset.type === 'video' ? 'video' : 'photo',
                uri: asset.uri,
                timestamp: Date.now(),
                label: 'Visual Capture',
            };
            await addEntry(entry);
        }
    };

    const handleToggleRecording = async () => {
        if (audioRecorder.isRecording) {
            // Stop
            try {
                audioRecorder.stop();
                const uri = audioRecorder.uri;
                if (uri) {
                    const entry: AudioEntry = {
                        id: `e-${Date.now()}`,
                        sessionId: session!.id,
                        projectId: project!.id,
                        type: 'audio',
                        uri: uri,
                        timestamp: Date.now(),
                        label: 'Voice Note',
                        transcript: '[Mock Transcript] User noted a potential issue with the current design iteration. Requires further testing.' // Mocked for MVP
                    };
                    await addEntry(entry);
                }
            } catch (err) {
                console.error('Failed to stop recording', err);
            }
        } else {
            // Start
            try {
                const permission = await AudioModule.requestRecordingPermissionsAsync();
                if (!permission.granted) {
                    Alert.alert('Error', 'Permission to access microphone is required!');
                    return;
                }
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
                <Card style={styles.toolsCard}>
                    <Typography variant="h3" style={{ marginBottom: spacing.md, textAlign: 'center' }}>Capture Progress</Typography>

                    <View style={styles.toolsRow}>
                        <Button
                            title="Camera"
                            icon={<Camera size={24} color={colors.secondaryText} />}
                            variant="secondary"
                            onPress={handlePickImage}
                            style={styles.toolBtn}
                        />
                        <Button
                            title={audioRecorder.isRecording ? "Stop" : "Voice Note"}
                            icon={audioRecorder.isRecording ? <Square size={24} color={colors.primaryText} /> : <Mic size={24} color={colors.secondaryText} />}
                            variant={audioRecorder.isRecording ? 'danger' : 'secondary'}
                            onPress={handleToggleRecording}
                            style={styles.toolBtn}
                        />
                    </View>

                    <Button
                        title="Text Note"
                        icon={<Type size={20} color={colors.secondaryText} />}
                        variant="secondary"
                        onPress={() => setIsAddingNote(true)}
                        style={{ marginTop: spacing.sm }}
                    />
                </Card>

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
                        <View style={styles.timelineDot} />
                        <Card style={styles.entryCard} noPadding>
                            <View style={styles.entryHeader}>
                                <Typography variant="caption" color={colors.textSecondary}>
                                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {entry.type.toUpperCase()}
                                </Typography>
                            </View>
                            <View style={styles.entryBody}>
                                {entry.type === 'note' && <Typography variant="body1">{(entry as NoteEntry).text}</Typography>}
                                {(entry.type === 'photo' || entry.type === 'video') && (
                                    <View>
                                        <Typography variant="body2" color={colors.textSecondary}>{entry.label}</Typography>
                                        <Image source={{ uri: (entry as MediaEntry).uri }} style={styles.imagePreview} />
                                    </View>
                                )}
                                {entry.type === 'audio' && (
                                    <View>
                                        <Typography variant="body2" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
                                            🎙️ {entry.label} (Transcription Mock)
                                        </Typography>
                                        <Typography variant="body1" style={{ fontStyle: 'italic' }}>
                                            "{(entry as AudioEntry).transcript}"
                                        </Typography>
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

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm,
        backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border,
    },
    container: { padding: spacing.md, gap: spacing.md },
    toolsCard: { marginBottom: spacing.sm, alignItems: 'center', paddingVertical: spacing.xl },
    toolsRow: { flexDirection: 'row', gap: spacing.sm, width: '100%', justifyContent: 'center' },
    toolBtn: { flex: 1 },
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
