import { router, useFocusEffect } from 'expo-router';
import { BookOpen, Clock, Folder, PlayCircle } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../src/components/Card';
import { Typography } from '../src/components/Typography';
import { getProjects, getSessions, Session } from '../src/store/storage';
import { colors, spacing } from '../src/styles/theme';

export default function HomeDashboard() {
    const [recentSessions, setRecentSessions] = useState<Session[]>([]);
    const [projectCount, setProjectCount] = useState(0);

    const loadDashboardData = async () => {
        const sessions = await getSessions();
        const projects = await getProjects();
        setRecentSessions(sessions.sort((a, b) => b.createdAt - a.createdAt).slice(0, 3));
        setProjectCount(projects.length);
    };

    useFocusEffect(
        useCallback(() => {
            loadDashboardData();
        }, [])
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
                <View style={styles.header}>
                    <Typography variant="h1">Dashboard</Typography>
                    <Typography variant="body1" color={colors.textSecondary}>
                        Project Amber
                    </Typography>
                </View>

                {/* Start Session Bento Card */}
                <Card
                    style={[styles.bentoLarge, { backgroundColor: colors.primary }]}
                    onPress={() => router.push('/projects?selectMode=true')}
                >
                    <View style={styles.iconContainer}>
                        <PlayCircle size={32} color={colors.primaryText} />
                    </View>
                    <Typography variant="h2" color={colors.primaryText} style={styles.bentoTitle}>
                        Start Session
                    </Typography>
                    <Typography variant="body2" color={colors.primaryText} style={{ opacity: 0.8 }}>
                        Capture photos, audio, and notes
                    </Typography>
                </Card>

                <View style={styles.row}>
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

                {/* Recent Sessions */}
                <View style={styles.sectionHeader}>
                    <Typography variant="h3">Recent Sessions</Typography>
                </View>

                {recentSessions.length > 0 ? (
                    recentSessions.map(session => (
                        <Card
                            key={session.id}
                            style={styles.historyCard}
                            onPress={() => router.push(`/session/${session.id}`)}
                        >
                            <View style={styles.historyContent}>
                                <Typography variant="body1" weight="600">{session.title}</Typography>
                                <View style={styles.historyMeta}>
                                    <Clock size={14} color={colors.textSecondary} style={{ marginRight: 4 }} />
                                    <Typography variant="caption" color={colors.textSecondary}>
                                        {new Date(session.createdAt).toLocaleDateString()}
                                    </Typography>
                                </View>
                            </View>
                        </Card>
                    ))
                ) : (
                    <View style={styles.emptyState}>
                        <Typography variant="body2" color={colors.textSecondary}>
                            No recent sessions. Start documenting!
                        </Typography>
                    </View>
                )}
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
