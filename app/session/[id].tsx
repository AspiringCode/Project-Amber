import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Share, PlayCircle, PauseCircle, MoreHorizontal, Sparkles } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, TouchableOpacity, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { AmbientSlicePlayer } from '../../src/components/AmbientSlicePlayer';
import { FullTrackPlayer } from '../../src/components/FullTrackPlayer';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { AudioEntry, MediaEntry, NoteEntry, Session, SessionEntry, getEntriesForSession, getSessionById } from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

export default function SessionDetailScreen() {
    const { id, fromPlusFlow } = useLocalSearchParams<{ id: string; fromPlusFlow?: string }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);
    const showProjectsButton = fromPlusFlow === 'true';
    
    // Audio playback
    const [playingEntryId, setPlayingEntryId] = useState<string | null>(null);
    const audioPlayer = useAudioPlayer();
    const audioStatus = useAudioPlayerStatus(audioPlayer);

    const handlePlayAudio = (entry: AudioEntry) => {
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

    React.useEffect(() => {
        if (audioStatus.didJustFinish) {
            setPlayingEntryId(null);
        }
    }, [audioStatus.didJustFinish]);

    // Modal State
    const [modalVisible, setModalVisible] = useState(false);
    const [modalMedia, setModalMedia] = useState<MediaEntry | null>(null);

    const player = useVideoPlayer(modalMedia?.uri || '', p => {
        p.loop = true;
    });

    const loadData = useCallback(async () => {
        if (!id) return;
        const s = await getSessionById(id);
        if (s) {
            setSession(s);
            const e = await getEntriesForSession(s.id);
            setEntries(e);
        }
    }, [id]);

    useFocusEffect(useCallback(() => {
        loadData();
    }, [loadData]));

    if (!session) return null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.back()} style={{ paddingHorizontal: 0 }} />
                <View style={{ flex: 1 }}>
                    <Typography variant="h3" numberOfLines={1}>{session.title}</Typography>
                </View>
                <Button
                    variant="secondary"
                    title="Export"
                    icon={<Share size={18} color={colors.secondaryText} />}
                    onPress={() => router.push(`/session/export?sessionId=${session.id}`)}
                />
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.summaryBar}>
                    <Typography variant="body2" color={colors.textSecondary}>
                        {new Date(session.createdAt).toLocaleDateString()} • {entries.length} Entries
                    </Typography>
                </View>

                {showProjectsButton && (
                    <Button
                        title="Go to Projects"
                        variant="secondary"
                        onPress={() => router.replace('/(tabs)/projects' as any)}
                        style={{ alignSelf: 'flex-start', marginBottom: spacing.sm, borderRadius: radius.full }}
                    />
                )}

                {session.ambientRecording && session.ambientRecording.segments.length > 0 ? (
                    <FullTrackPlayer segments={session.ambientRecording.segments} />
                ) : null}

                {entries.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Typography variant="body1" color={colors.textSecondary}>This session has no recorded entries.</Typography>
                    </View>
                ) : (
                    <>
                        {/* 2x2 Grid for Photos & Videos */}
                        <View style={styles.mediaGrid}>
                            {entries.filter(e => e.type === 'photo' || e.type === 'video').map(entry => (
                                <TouchableOpacity 
                                    key={entry.id} 
                                    style={styles.gridImageContainer}
                                    onPress={() => { setModalMedia(entry as MediaEntry); setModalVisible(true); }}
                                    activeOpacity={0.8}
                                >
                                    <Image source={{ uri: (entry as MediaEntry).uri }} style={styles.gridImage} />
                                    {entry.type === 'video' && (
                                        <View style={styles.videoBadge}>
                                            <PlayCircle size={16} color="#FFF" />
                                        </View>
                                    )}
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Audio Notes Section */}
                        {entries.filter(e => e.type === 'audio').length > 0 && (
                            <View style={styles.sectionBlock}>
                                {entries.filter(e => e.type === 'audio').map(entry => (
                                    <Card key={entry.id} style={[styles.sectionCard, { borderColor: colors.border }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                                                <View style={[styles.iconCircle, { backgroundColor: colors.tagBg }]}>
                                                    <PlayCircle size={16} color={colors.primary} />
                                                </View>
                                                <View>
                                                    <Typography variant="h3">Audio Note</Typography>
                                                    <Typography variant="caption" color={colors.textSecondary}>Audio Transcript</Typography>
                                                </View>
                                            </View>
                                            <MoreHorizontal size={20} color={colors.textTertiary} />
                                        </View>

                                        {(() => {
                                            const audio = entry as AudioEntry;
                                            if (audio.transcript) {
                                                return (
                                                    <Typography variant="body2" color={colors.textSecondary}
                                                        style={{ marginVertical: spacing.sm, fontStyle: 'italic' }}>
                                                        {audio.transcript}
                                                    </Typography>
                                                );
                                            }
                                            const text = audio.transcriptionStatus === 'pending'
                                                ? 'Transcribing...'
                                                : audio.transcriptionStatus === 'failed'
                                                    ? '(transcription unavailable)'
                                                    : audio.transcriptionStatus === 'complete'
                                                        ? '(no speech detected)'
                                                        : 'Waiting...';
                                            return (
                                                <Typography variant="body2" color={colors.textTertiary}
                                                    style={{ marginVertical: spacing.sm, fontStyle: 'italic' }}>
                                                    {text}
                                                </Typography>
                                            );
                                        })()}

                                        {(entry as AudioEntry).ambientSegmentRef && session.ambientRecording ? (
                                            <AmbientSlicePlayer
                                                segments={session.ambientRecording.segments}
                                                startMs={(entry as AudioEntry).ambientSegmentRef!.startMs}
                                                endMs={(entry as AudioEntry).ambientSegmentRef!.endMs}
                                            />
                                        ) : (
                                            <TouchableOpacity onPress={() => handlePlayAudio(entry as AudioEntry)} activeOpacity={0.7} style={styles.waveformRow}>
                                                {playingEntryId === entry.id && audioStatus.playing
                                                    ? <PauseCircle size={28} color={colors.primary} />
                                                    : <PlayCircle size={28} color={colors.primary} />
                                                }
                                                <View style={styles.waveformBars}>
                                                    {[...Array(30)].map((_, i) => (
                                                        <View key={i} style={[styles.waveBar, {
                                                            height: 6 + (i * 7 % 16),
                                                            opacity: playingEntryId === entry.id && audioStatus.playing ? 0.75 : 0.3,
                                                        }]} />
                                                    ))}
                                                </View>
                                            </TouchableOpacity>
                                        )}
                                    </Card>
                                ))}
                            </View>
                        )}

                        {/* Typed Notes Section */}
                        {entries.filter(e => e.type === 'note').length > 0 && (
                            <View style={styles.sectionBlock}>
                                {entries.filter(e => e.type === 'note').map(entry => (
                                    <Card key={entry.id} style={[styles.sectionCard, { backgroundColor: colors.noteCardBg, borderColor: colors.tagBg }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                                                <View style={[styles.iconCircle, { backgroundColor: colors.tagBg }]}>
                                                    <Typography variant="caption" weight="600" color={colors.accent}>T</Typography>
                                                </View>
                                                <Typography variant="h3" color={colors.accent}>Typed Note</Typography>
                                            </View>
                                            <MoreHorizontal size={20} color={colors.accent} />
                                        </View>
                                        <Typography variant="body1" style={{ marginTop: spacing.sm, color: colors.accent }}>
                                            {(entry as NoteEntry).text}
                                        </Typography>
                                    </Card>
                                ))}
                            </View>
                        )}

                        {/* Autogenerated Summary Footer */}
                        <Card style={[styles.sectionCard, { backgroundColor: colors.heroBg, borderColor: colors.primary, marginTop: spacing.sm }]}>
                            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.sm }}>
                                <Sparkles size={20} color={colors.primary} />
                                <View>
                                    <Typography variant="body1" weight="600" color={colors.accent}>
                                        Autogenerated Documentation Summary
                                    </Typography>
                                    <Typography variant="caption" color={colors.textTertiary}>Autogenerated Documentation</Typography>
                                </View>
                            </View>
                            <Typography variant="body2" color={colors.textSecondary}>
                                {'Tap "Export" to generate full structured summary.'}
                            </Typography>
                        </Card>
                    </>
                )}
            </ScrollView>

            <Modal visible={modalVisible} transparent={true} animationType="fade" onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={styles.modalHeader}>
                        <Button 
                            title="Close" 
                            onPress={() => setModalVisible(false)} 
                            variant="ghost" 
                        />
                    </SafeAreaView>
                    
                    <View style={styles.modalContent}>
                        <View style={styles.modalMediaFrame}>
                        {modalMedia?.type === 'photo' && (
                            <Image 
                                source={{ uri: modalMedia.uri }} 
                                style={styles.fullMedia} 
                                resizeMode="contain" 
                            />
                        )}
                        {modalMedia?.type === 'video' && (
                            <VideoView
                                style={styles.fullMedia}
                                player={player}
                                allowsFullscreen={true}
                                allowsPictureInPicture={false}
                            />
                        )}
                        </View>
                        {modalMedia && (
                            <ScrollView
                                style={styles.captionScroll}
                                contentContainerStyle={styles.captionBox}
                                showsVerticalScrollIndicator
                            >
                                {modalMedia.aiCaption ? (
                                    <Typography variant="body2" color="#FFFFFF" style={{ textAlign: 'center' }}>
                                        {modalMedia.aiCaption}
                                    </Typography>
                                ) : (
                                    <Typography variant="caption" color="rgba(255,255,255,0.6)" style={{ textAlign: 'center', fontStyle: 'italic' }}>
                                        Generate a summary to caption this {modalMedia.type}.
                                    </Typography>
                                )}
                                {modalMedia.type === 'video' && (modalMedia.aiFrameCaptions?.length ?? 0) > 1 && (
                                    <View style={{ marginTop: spacing.sm, gap: 2 }}>
                                        {modalMedia.aiFrameCaptions!.map(frame => (
                                            <Typography key={frame.timestampMs} variant="caption" color="rgba(255,255,255,0.7)" style={{ textAlign: 'center' }}>
                                                {`${Math.round(frame.timestampMs / 1000)}s — ${frame.caption}`}
                                            </Typography>
                                        ))}
                                    </View>
                                )}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>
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
        summaryBar: { marginBottom: spacing.sm },
        container: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
        mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
        gridImageContainer: { width: '48%', aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden' },
        gridImage: { width: '100%', height: '100%', backgroundColor: colors.secondary },
        sectionBlock: { gap: spacing.sm, marginBottom: spacing.md },
        sectionCard: { padding: spacing.md, borderWidth: 1, borderRadius: radius.lg },
        cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
        iconCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
        waveformRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
        waveformBars: { flexDirection: 'row', flex: 1, height: 28, alignItems: 'center', justifyContent: 'space-between' },
        waveBar: { width: 3, borderRadius: 2, backgroundColor: colors.primary },
        videoBadge: { position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.6)', padding: 6, borderRadius: 16 },
        emptyState: { padding: spacing.xl, alignItems: 'center' },
        modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
        modalHeader: { width: '100%', alignItems: 'flex-end', paddingRight: spacing.md },
        modalContent: { flex: 1, alignItems: 'center' },
        modalMediaFrame: { width: '100%', height: '58%', justifyContent: 'center', alignItems: 'center' },
        fullMedia: { width: '100%', height: '100%' },
        captionScroll: { width: '100%', flex: 1 },
        captionBox: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, width: '100%' },
    });
