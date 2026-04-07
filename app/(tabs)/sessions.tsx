import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Camera, Folder, List, Mic, Type } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import { getEntries, getProjects, getSessions, Session } from '../../src/store/storage';

type SessionWithMeta = Session & {
    projectName: string;
    counts: { photo: number; video: number; audio: number; note: number };
};

function groupByDate(sessions: SessionWithMeta[]): [string, SessionWithMeta[]][] {
    const map = new Map<string, SessionWithMeta[]>();
    for (const s of sessions) {
        const key = new Date(s.createdAt).toLocaleDateString('en-US', {
            weekday: 'long', month: 'long', day: 'numeric',
        });
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(s);
    }
    return Array.from(map.entries());
}

export default function SessionsTab() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [groups, setGroups] = useState<[string, SessionWithMeta[]][]>([]);

    const load = useCallback(async () => {
        const [projects, sessions, entries] = await Promise.all([
            getProjects(), getSessions(), getEntries(),
        ]);
        const map = new Map(projects.map(p => [p.id, p.name]));
        const enriched: SessionWithMeta[] = sessions
            .sort((a, b) => b.createdAt - a.createdAt)
            .map(s => {
                const es = entries.filter(e => e.sessionId === s.id);
                return {
                    ...s,
                    projectName: map.get(s.projectId) ?? 'Unknown Project',
                    counts: {
                        photo: es.filter(e => e.type === 'photo').length,
                        video: es.filter(e => e.type === 'video').length,
                        audio: es.filter(e => e.type === 'audio').length,
                        note: es.filter(e => e.type === 'note').length,
                    },
                };
            });
        setGroups(groupByDate(enriched));
    }, []);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Typography variant="h2">Sessions</Typography>
            </View>
            <ScrollView contentContainerStyle={styles.container}>
                {groups.length === 0 ? (
                    <View style={styles.empty}>
                        <List size={48} color={colors.border} />
                        <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                            No sessions yet.
                        </Typography>
                    </View>
                ) : (
                    groups.map(([dateLabel, items]) => (
                        <View key={dateLabel} style={{ marginBottom: spacing.lg }}>
                            <Typography variant="caption" weight="600" color={colors.textSecondary}
                                style={styles.dateLabel}>
                                {dateLabel.toUpperCase()}
                            </Typography>
                            {items.map(s => (
                                <Card key={s.id} style={styles.card} onPress={() => router.push(`/session/${s.id}`)}>
                                    <View style={styles.projectRow}>
                                        <Folder size={13} color={colors.accent} />
                                        <Typography variant="caption" weight="600" color={colors.accent}>{s.projectName}</Typography>
                                    </View>
                                    <Typography variant="h3" style={{ marginBottom: spacing.xs }}>{s.title}</Typography>
                                    <View style={styles.metaRow}>
                                        <Typography variant="caption" color={colors.textTertiary}>
                                            {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Typography>
                                        <View style={styles.badges}>
                                            {s.counts.photo > 0 && (
                                                <View style={[styles.badge, { backgroundColor: colors.tagBg }]}>
                                                    <Camera size={11} color={colors.tagText} />
                                                    <Typography variant="caption" color={colors.tagText}>{s.counts.photo}</Typography>
                                                </View>
                                            )}
                                            {s.counts.audio > 0 && (
                                                <View style={[styles.badge, { backgroundColor: colors.tagBg }]}>
                                                    <Mic size={11} color={colors.tagText} />
                                                    <Typography variant="caption" color={colors.tagText}>{s.counts.audio}</Typography>
                                                </View>
                                            )}
                                            {s.counts.note > 0 && (
                                                <View style={[styles.badge, { backgroundColor: colors.tagBg }]}>
                                                    <Type size={11} color={colors.tagText} />
                                                    <Typography variant="caption" color={colors.tagText}>{s.counts.note}</Typography>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                </Card>
                            ))}
                        </View>
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: { padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
            backgroundColor: colors.background },
        container: { padding: spacing.md, paddingBottom: spacing.xxl },
        dateLabel: { marginBottom: spacing.sm, letterSpacing: 0.8 },
        card: { marginBottom: spacing.sm },
        projectRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: spacing.xs },
        metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
        badges: { flexDirection: 'row', gap: spacing.xs },
        badge: { flexDirection: 'row', alignItems: 'center', gap: 3,
            paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full },
        empty: { padding: spacing.xl, alignItems: 'center', marginTop: spacing.xl },
    });
