import { router, useFocusEffect } from 'expo-router';
import { Activity, BookOpen, Clock, Folder, PlayCircle } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { getProjects, getSessions, Session } from '../../src/store/storage';
import { colors, spacing } from '../../src/styles/theme';

export default function HomeDashboard() {
    const [recentSessions, setRecentSessions] = useState<Session[]>([]);
    const [projectCount, setProjectCount] = useState(0);

    const loadDashboardData = async () => {
        const sessions = await getSessions();
        const projects = await getProjects();
        setRecentSessions(sessions.sort((a, b) => b.createdAt - a.createdAt));
        setProjectCount(projects.filter(p => !p.isArchived).length);
    };

    useFocusEffect(
        useCallback(() => {
            loadDashboardData();
        }, [])
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
                <View style={[styles.header, { marginBottom: spacing.sm }]}>
                    <Typography variant="h1">Dashboard</Typography>
                    <Typography variant="body1" color={colors.textSecondary}>
                        Project Amber
                    </Typography>
                </View>

                {/* Welcome Banner */}
                <Card style={[styles.bentoLarge, { 
                    backgroundColor: colors.card, 
                    marginBottom: spacing.md, 
                    minHeight: 140, 
                    borderLeftWidth: 4, 
                    borderLeftColor: colors.primary,
                    justifyContent: 'center'
                }]}>
                    <Typography variant="h1">
                        Welcome, <Typography variant="h1" color={colors.primary}>User!</Typography>
                    </Typography>
                    <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                        Ready to document your next session?
                    </Typography>
                </Card>

                <View style={[styles.row, { minHeight: 180, marginBottom: spacing.md }]}>
                {/* Recents Bento Card */}
                <Card style={[styles.bentoSmall, { flex: 0.8 }]} onPress={() => router.push('/raw')}>
                    <Typography variant="h3" style={{ marginBottom: spacing.xs }}>Recent Sessions</Typography>
                    {recentSessions.length > 0 ? (
                        recentSessions.slice(0, 2).map(session => (
                            <View key={session.id} style={{ marginTop: spacing.xs }}>
                                <Typography variant="body2" weight="600" numberOfLines={1}>{session.title}</Typography>
                                <View style={styles.historyMeta}>
                                    <Clock size={12} color={colors.textSecondary} style={{ marginRight: 4 }} />
                                    <Typography variant="caption" color={colors.textSecondary}>
                                        {new Date(session.createdAt).toLocaleDateString()}
                                    </Typography>
                                </View>
                            </View>
                        ))
                    ) : (
                        <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.md }}>
                            No sessions found.
                        </Typography>
                    )}
                </Card>

                {/* Analytics Bento Card */}
                <Card style={[styles.bentoSmall, { flex: 1.2, backgroundColor: colors.secondary, gap: 0 }]}>
                    <Activity size={24} color={colors.primary} />
                    <Typography variant="h3" style={[styles.bentoTitleSmall, { marginBottom: spacing.md }]}>Activity</Typography>
                    <View style={{ marginBottom: spacing.sm }}>
                        <Typography variant="h2" color={colors.text}>{projectCount}</Typography>
                        <Typography variant="caption" color={colors.textSecondary}>Active Projects</Typography>
                    </View>
                    <View>
                        <Typography variant="h2" color={colors.text}>{recentSessions.length}</Typography>
                        <Typography variant="caption" color={colors.textSecondary}>Total Sessions</Typography>
                    </View>
                </Card>
            </View>

            <View style={[styles.row, { marginBottom: spacing.md }]}>
                {/* Projects Bento Card */}
                <Card style={styles.bentoSmall} onPress={() => router.push('/projects')}>
                    <Folder size={28} color={colors.accent} />
                    <Typography variant="h3" style={styles.bentoTitleSmall}>Projects</Typography>
                    <Typography variant="body2" color={colors.textSecondary}>
                        {projectCount} Active
                    </Typography>
                </Card>

                {/* Templates Bento Card */}
                <Card style={styles.bentoSmall} onPress={() => router.push('/templates')}>
                    <BookOpen size={28} color={colors.success} />
                    <Typography variant="h3" style={styles.bentoTitleSmall}>Templates</Typography>
                    <Typography variant="body2" color={colors.textSecondary}>
                        Documentation
                    </Typography>
                </Card>
            </View>

            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    container: {
        padding: spacing.lg,
        paddingTop: spacing.xxl,
        gap: spacing.md,
    },
    header: {
        marginBottom: spacing.md,
    },
    bentoLarge: {
        padding: spacing.xl,
        gap: spacing.sm,
    },
    iconContainer: {
        marginBottom: spacing.sm,
    },
    bentoTitle: {
        marginTop: spacing.xs,
    },
    row: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    bentoSmall: {
        flex: 1,
        gap: spacing.sm,
        alignItems: 'flex-start',
    },
    bentoTitleSmall: {
        marginTop: spacing.sm,
    },
    sectionHeader: {
        marginTop: spacing.lg,
        marginBottom: spacing.xs,
    },
    historyCard: {
        marginBottom: spacing.sm,
    },
    historyContent: {
        flexDirection: 'column',
        gap: spacing.xs,
    },
    historyMeta: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    emptyState: {
        padding: spacing.xl,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
