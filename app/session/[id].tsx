import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Share } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { AudioEntry, MediaEntry, NoteEntry, Session, SessionEntry, getEntriesForSession, getSessionById } from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

export default function SessionDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);

    const loadData = async () => {
        if (!id) return;
        const s = await getSessionById(id);
        if (s) {
            setSession(s);
            const e = await getEntriesForSession(s.id);
            setEntries(e);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [id])
    );

    if (!session) return null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.push('/')} style={{ paddingHorizontal: 0 }} />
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
                    entries.map((entry) => (
                        <Card key={entry.id} style={styles.entryCard} noPadding>
                            <View style={styles.entryHeader}>
                                <Typography variant="caption" color={colors.textSecondary}>
                                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {entry.type.toUpperCase()}
                                </Typography>
                            </View>
                            <View style={styles.entryBody}>
                                {entry.type === 'note' && <Typography variant="body1">{(entry as NoteEntry).text}</Typography>}
                                {(entry.type === 'photo' || entry.type === 'video') && (
                                    <View>
                                        <Typography variant="body2" weight="600" style={{ marginBottom: spacing.xs }}>{entry.label}</Typography>
                                        <Image source={{ uri: (entry as MediaEntry).uri }} style={styles.imagePreview} />
                                    </View>
                                )}
                                {entry.type === 'audio' && (
                                    <View>
                                        <Typography variant="body2" weight="600" style={{ marginBottom: spacing.xs }}>🎙️ {entry.label}</Typography>
                                        <Typography variant="body1" style={{ fontStyle: 'italic', backgroundColor: colors.secondary, padding: spacing.sm, borderRadius: radius.sm }}>
                                            "{(entry as AudioEntry).transcript}"
                                        </Typography>
                                    </View>
                                )}
                            </View>
                        </Card>
                    ))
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
    summaryBar: { marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
    container: { padding: spacing.md, gap: spacing.md },
    entryCard: { marginBottom: spacing.xs },
    entryHeader: {
        padding: spacing.md, paddingBottom: spacing.xs,
        borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.secondary
    },
    entryBody: { padding: spacing.md },
    imagePreview: { width: '100%', height: 200, borderRadius: radius.md, backgroundColor: colors.border },
    emptyState: { padding: spacing.xl, alignItems: 'center' },
});
