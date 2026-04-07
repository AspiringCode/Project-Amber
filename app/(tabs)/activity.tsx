import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Activity, Camera, Mic, Type, Folder } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import { getEntries, getProjects, getSessions, Session } from '../../src/store/storage';

type SessionWithMeta = Session & {
    projectName: string;
    entryCounts: { photo: number; video: number; audio: number; note: number };
};

function groupByDate(sessions: SessionWithMeta[]): Record<string, SessionWithMeta[]> {
    const groups: Record<string, SessionWithMeta[]> = {};
    for (const s of sessions) {
        const key = new Date(s.createdAt).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
        });
        if (!groups[key]) groups[key] = [];
        groups[key].push(s);
    }
    return groups;
}

export default function ActivityScreen() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [sessionGroups, setSessionGroups] = useState<Record<string, SessionWithMeta[]>>({});

    const loadActivity = useCallback(async () => {
        const [projects, sessions, entries] = await Promise.all([
            getProjects(),
            getSessions(),
            getEntries(),
        ]);

        const projectMap = new Map(projects.map(p => [p.id, p]));

        const enriched: SessionWithMeta[] = sessions
            .sort((a, b) => b.createdAt - a.createdAt)
            .map(s => {
                const sessionEntries = entries.filter(e => e.sessionId === s.id);
                return {
                    ...s,
                    projectName: projectMap.get(s.projectId)?.name ?? 'Unknown Project',
                    entryCounts: {
                        photo: sessionEntries.filter(e => e.type === 'photo').length,
                        video: sessionEntries.filter(e => e.type === 'video').length,
                        audio: sessionEntries.filter(e => e.type === 'audio').length,
                        note: sessionEntries.filter(e => e.type === 'note').length,
                    },
                };
            });

        setSessionGroups(groupByDate(enriched));
    }, []);

    useFocusEffect(useCallback(() => {
        loadActivity();
    }, [loadActivity]));

    const dateKeys = Object.keys(sessionGroups);
    const totalEntries = (c: SessionWithMeta['entryCounts']) =>
        c.photo + c.video + c.audio + c.note;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Typography variant="h2">Activity</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {dateKeys.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Activity size={48} color={colors.border} style={{ marginBottom: spacing.sm }} />
                        <Typography variant="body1" color={colors.textSecondary}>
                            No sessions recorded yet.
                        </Typography>
                    </View>
                ) : (
                    dateKeys.map(dateLabel => (
                        <View key={dateLabel} style={{ marginBottom: spacing.lg }}>
                            <Typography variant="caption" weight="600" color={colors.textSecondary} style={styles.dateLabel}>
                                {dateLabel}
                            </Typography>

                            {sessionGroups[dateLabel].map(session => (
                                <Card
                                    key={session.id}
                                    style={styles.sessionCard}
                                    onPress={() => router.push(`/session/${session.id}`)}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs }}>
                                        <Folder size={14} color={colors.accent} />
                                        <Typography variant="caption" weight="600" color={colors.accent}>
                                            {session.projectName}
                                        </Typography>
                                    </View>

                                    <Typography variant="h3">{session.title}</Typography>

                                    <View style={styles.metaRow}>
                                        <Typography variant="caption" color={colors.textTertiary}>
                                            {new Date(session.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Typography>
                                        <View style={styles.entryBadges}>
                                            {session.entryCounts.photo > 0 && (
                                                <View style={styles.badge}>
                                                    <Camera size={12} color={colors.textSecondary} />
                                                    <Typography variant="caption" color={colors.textSecondary}>{session.entryCounts.photo}</Typography>
                                                </View>
                                            )}
                                            {session.entryCounts.video > 0 && (
                                                <View style={styles.badge}>
                                                    <Camera size={12} color={colors.textSecondary} />
                                                    <Typography variant="caption" color={colors.textSecondary}>{session.entryCounts.video}v</Typography>
                                                </View>
                                            )}
                                            {session.entryCounts.audio > 0 && (
                                                <View style={styles.badge}>
                                                    <Mic size={12} color={colors.textSecondary} />
                                                    <Typography variant="caption" color={colors.textSecondary}>{session.entryCounts.audio}</Typography>
                                                </View>
                                            )}
                                            {session.entryCounts.note > 0 && (
                                                <View style={styles.badge}>
                                                    <Type size={12} color={colors.textSecondary} />
                                                    <Typography variant="caption" color={colors.textSecondary}>{session.entryCounts.note}</Typography>
                                                </View>
                                            )}
                                            {totalEntries(session.entryCounts) === 0 && (
                                                <Typography variant="caption" color={colors.textTertiary}>No entries</Typography>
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
        header: {
            padding: spacing.md,
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        container: {
            padding: spacing.md,
            paddingBottom: spacing.xxl,
        },
        dateLabel: {
            marginBottom: spacing.sm,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
        },
        sessionCard: {
            marginBottom: spacing.sm,
        },
        metaRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: spacing.sm,
        },
        entryBadges: {
            flexDirection: 'row',
            gap: spacing.sm,
            alignItems: 'center',
        },
        badge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            backgroundColor: colors.secondary,
            paddingHorizontal: spacing.xs + 2,
            paddingVertical: 2,
            borderRadius: radius.sm,
        },
        emptyState: {
            padding: spacing.xl,
            alignItems: 'center',
            marginTop: spacing.xl,
        },
    });
