import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, TouchableOpacity, View, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Folder, ChevronDown, ChevronUp, Database, X } from 'lucide-react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { colors, radius, spacing } from '../../src/styles/theme';
import { getProjects, getSessions, getEntries, Project, Session, SessionEntry, MediaEntry, NoteEntry, AudioEntry } from '../../src/store/storage';
import { Button } from '../../src/components/Button';

// Group entries conceptually
type GroupedData = {
    project: Project;
    entries: SessionEntry[];
    expanded: boolean;
};

export default function RawDataScreen() {
    const [groups, setGroups] = useState<GroupedData[]>([]);
    
    // Modal State
    const [modalVisible, setModalVisible] = useState(false);
    const [modalMedia, setModalMedia] = useState<MediaEntry | null>(null);

    const player = useVideoPlayer(modalMedia?.uri || '', p => {
        p.loop = true;
    });

    const loadRawData = async () => {
        const projects = await getProjects();
        const entries = await getEntries();

        const newGroups = projects.map(p => ({
            project: p,
            entries: entries.filter(e => e.projectId === p.id),
            expanded: false
        })).filter(g => g.entries.length > 0); // Only show projects with data

        setGroups(newGroups);
    };

    useFocusEffect(
        useCallback(() => {
            loadRawData();
        }, [])
    );

    const toggleGroup = (projectId: string) => {
        setGroups(prev => prev.map(g => 
            g.project.id === projectId ? { ...g, expanded: !g.expanded } : g
        ));
    };

    const handleMediaPress = (entry: MediaEntry) => {
        setModalMedia(entry);
        setModalVisible(true);
    };

    const renderEntry = (entry: SessionEntry) => {
        switch (entry.type) {
            case 'photo':
            case 'video':
                return (
                    <TouchableOpacity 
                        key={entry.id} 
                        style={styles.mediaItem} 
                        onPress={() => handleMediaPress(entry as MediaEntry)}
                    >
                        <Image source={{ uri: (entry as MediaEntry).uri }} style={styles.thumbnail} />
                        {entry.type === 'video' && (
                            <View style={styles.videoBadge}>
                                <Typography variant="caption" color={colors.primaryText}>VIDEO</Typography>
                            </View>
                        )}
                    </TouchableOpacity>
                );
            case 'note':
                return (
                    <View key={entry.id} style={styles.textItem}>
                        <Typography variant="caption" color={colors.textSecondary}>TXT • {new Date(entry.timestamp).toLocaleDateString()}</Typography>
                        <Typography variant="body2" numberOfLines={3}>{(entry as NoteEntry).text}</Typography>
                    </View>
                );
            case 'audio':
                return (
                    <View key={entry.id} style={styles.textItem}>
                        <Typography variant="caption" color={colors.textSecondary}>AUDIO • {new Date(entry.timestamp).toLocaleDateString()}</Typography>
                        <Typography variant="body2" numberOfLines={2} style={{ fontStyle: 'italic' }}>
                            "{(entry as AudioEntry).transcript}"
                        </Typography>
                    </View>
                );
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Database size={28} color={colors.primary} />
                <View>
                    <Typography variant="h2">Raw Store</Typography>
                    <Typography variant="body2" color={colors.textSecondary}>
                       Direct access to all captured files
                    </Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {groups.length === 0 ? (
                    <Typography variant="body1" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: spacing.xl }}>
                        No raw data captured yet.
                    </Typography>
                ) : (
                    groups.map(group => (
                        <Card key={group.project.id} style={styles.groupCard} noPadding>
                            <TouchableOpacity 
                                style={styles.groupHeader} 
                                onPress={() => toggleGroup(group.project.id)}
                            >
                                <View style={styles.groupTitleInfo}>
                                    <Folder size={20} color={colors.accent} />
                                    <Typography variant="h3">{group.project.name}</Typography>
                                    <Typography variant="caption" color={colors.textTertiary}>
                                        ({group.entries.length} items)
                                    </Typography>
                                </View>
                                {group.expanded ? <ChevronUp size={20} color={colors.textSecondary} /> : <ChevronDown size={20} color={colors.textSecondary} />}
                            </TouchableOpacity>

                            {group.expanded && (
                                <View style={styles.groupBody}>
                                    <View style={styles.mediaGrid}>
                                        {group.entries.filter(e => e.type === 'photo' || e.type === 'video').map(renderEntry)}
                                    </View>
                                    <View style={styles.textList}>
                                        {group.entries.filter(e => e.type === 'note' || e.type === 'audio').map(renderEntry)}
                                    </View>
                                </View>
                            )}
                        </Card>
                    ))
                )}
            </ScrollView>

            <Modal visible={modalVisible} transparent={true} animationType="fade" onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={styles.modalHeader}>
                        <Button 
                            title="" 
                            icon={<X size={24} color="#FFF" />} 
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

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md,
        borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.card
    },
    container: { padding: spacing.md, gap: spacing.md },
    groupCard: { marginBottom: spacing.xs, overflow: 'hidden' },
    groupHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        padding: spacing.md, backgroundColor: colors.card,
    },
    groupTitleInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    groupBody: {
        padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border,
        backgroundColor: colors.background
    },
    mediaGrid: {
        flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm
    },
    mediaItem: {
        width: '31%', aspectRatio: 1, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.border, position: 'relative'
    },
    thumbnail: { width: '100%', height: '100%' },
    videoBadge: {
        position: 'absolute', bottom: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4
    },
    textList: { gap: spacing.sm },
    textItem: {
        padding: spacing.sm, backgroundColor: colors.card, borderRadius: radius.sm,
        borderWidth: 1, borderColor: colors.border
    },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
    modalHeader: { width: '100%', alignItems: 'flex-end', paddingRight: spacing.md },
    modalContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    fullMedia: { width: '100%', height: '80%' }
});
