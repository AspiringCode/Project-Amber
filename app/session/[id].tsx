import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Share, PlayCircle, PauseCircle, MoreHorizontal, Sparkles } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, TouchableOpacity, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { AudioEntry, MediaEntry, NoteEntry, Session, SessionEntry, getEntriesForSession, getSessionById } from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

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

export default function SessionDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);
    
    // Audio playback
    const [playingEntryId, setPlayingEntryId] = useState<string | null>(null);
    const audioPlayer = useAudioPlayer();
    const audioStatus = useAudioPlayerStatus(audioPlayer);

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
                                    <Card key={entry.id} style={styles.styledCard}>
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                                                <View style={styles.iconCircleSmallAmber}>
                                                    <PlayCircle size={16} color={colors.primary} />
                                                </View>
                                                <View>
                                                    <Typography variant="h3">Audio Note</Typography>
                                                    <Typography variant="caption" color={colors.textSecondary}>Audio Transcript</Typography>
                                                </View>
                                            </View>
                                            <MoreHorizontal size={20} color={colors.textTertiary} />
                                        </View>

                                        {(entry as AudioEntry).transcript ? (
                                            <Typography variant="body2" color={colors.textSecondary} style={{ marginVertical: spacing.sm, fontStyle: 'italic' }}>
                                                {(entry as AudioEntry).transcript}
                                            </Typography>
                                        ) : null}

                                        <TouchableOpacity onPress={() => handlePlayAudio(entry as AudioEntry)} activeOpacity={0.7} style={styles.waveformRow}>
                                            {playingEntryId === entry.id && audioStatus.playing
                                                ? <PauseCircle size={28} color={colors.primary} />
                                                : <PlayCircle size={28} color={colors.primary} />
                                            }
                                            <View style={{ flexDirection: 'row', flex: 1, height: 24, alignItems: 'center', justifyContent: 'space-between', marginLeft: spacing.sm }}>
                                                {createWaveHeights(entry.id, 30, 8, 16).map((height, i) => (
                                                    <View
                                                        key={i}
                                                        style={[
                                                            styles.waveBar,
                                                            {
                                                                height,
                                                                opacity: playingEntryId === entry.id && audioStatus.playing ? 0.95 : 0.3,
                                                            },
                                                        ]}
                                                    />
                                                ))}
                                            </View>
                                        </TouchableOpacity>
                                    </Card>
                                ))}
                            </View>
                        )}

                        {/* Typed Notes Section */}
                        {entries.filter(e => e.type === 'note').length > 0 && (
                            <View style={styles.sectionBlock}>
                                {entries.filter(e => e.type === 'note').map(entry => (
                                    <Card key={entry.id} style={[styles.styledCard, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                                                <View style={styles.iconCircleSmallAmber}>
                                                    <Typography variant="body1" weight="600" color={colors.primary}>T</Typography>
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
                        <Card style={[styles.styledCard, { backgroundColor: '#FFFBEB', borderColor: colors.primary, marginTop: spacing.lg }]}>
                            <View style={[styles.cardHeader, { marginBottom: spacing.sm }]}>
                                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                                    <Sparkles size={20} color={colors.primary} />
                                    <View>
                                        <Typography variant="body1" weight="600" color={colors.accent}>Autogenerated Documentation Summary</Typography>
                                        <Typography variant="caption" color={colors.textTertiary}>AI Generated from Session Data</Typography>
                                    </View>
                                </View>
                            </View>
                            <Typography variant="body2" color={colors.textSecondary}>
                                {'Waiting for finalization... Tap "Export" to generate full document.'}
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
        summaryBar: { marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
        container: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
        mediaGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            marginBottom: spacing.md,
        },
        gridImageContainer: {
            width: '48%',
            aspectRatio: 1,
            borderRadius: radius.md,
            overflow: 'hidden',
            position: 'relative',
        },
        gridImage: {
            width: '100%',
            height: '100%',
            backgroundColor: colors.secondary,
        },
        sectionBlock: {
            marginBottom: spacing.md,
            gap: spacing.sm,
        },
        styledCard: {
            padding: spacing.md,
            borderWidth: 1,
            borderColor: colors.border,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.05,
            shadowRadius: 4,
            elevation: 2,
        },
        cardHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        iconCircleSmallAmber: {
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: '#FEF3C7',
            alignItems: 'center',
            justifyContent: 'center',
        },
        waveformRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 32,
            marginTop: spacing.sm,
            paddingHorizontal: spacing.sm,
        },
        waveBar: {
            width: 3,
            borderRadius: 2,
            backgroundColor: colors.primary,
        },
        videoBadge: {
            position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.6)',
            padding: 6, borderRadius: 16
        },
        emptyState: { padding: spacing.xl, alignItems: 'center' },
        modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
        modalHeader: { width: '100%', alignItems: 'flex-end', paddingRight: spacing.md },
        modalContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
        fullMedia: { width: '100%', height: '80%' }
    });
