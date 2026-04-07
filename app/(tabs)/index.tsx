import { router, useFocusEffect } from 'expo-router';
import { BookOpen, Clock, Folder, FolderOpen, Menu, Bell, User, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { getProjects, getSessions, Session } from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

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
                {/* Mock Header */}
                <View style={styles.header}>
                    <TouchableOpacity>
                        <Menu size={24} color={colors.text} />
                    </TouchableOpacity>
                    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                        <TouchableOpacity>
                            <Bell size={24} color={colors.text} />
                        </TouchableOpacity>
                        <View style={styles.avatar}>
                            <User size={16} color="#FFF" />
                        </View>
                    </View>
                </View>

                {/* Big Action Card */}
                <Card style={styles.largeActionCard} onPress={() => router.push('/projects?selectMode=true')}>
                    <Typography variant="h2" style={{ width: '60%' }}>Start New Documentation Session</Typography>
                    <View style={styles.largePlusBtn}>
                        <Plus size={32} color={colors.primaryText} />
                    </View>
                </Card>

                {/* 2x2 Grid */}
                <View style={[styles.row, { marginBottom: spacing.md }]}>
                    <Card style={[styles.bentoSmall, styles.gridItem]} onPress={() => router.push('/raw')}>
                        <Clock size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.gridItemText}>Recent Sessions</Typography>
                    </Card>

                    <Card style={[styles.bentoSmall, styles.gridItem]} onPress={() => router.push('/projects')}>
                        <Folder size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.gridItemText}>My Projects</Typography>
                    </Card>
                </View>

                <View style={styles.row}>
                    <Card style={[styles.bentoSmall, styles.gridItem]} onPress={() => router.push('/templates')}>
                        <BookOpen size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.gridItemText}>Document Templates</Typography>
                    </Card>

                    <Card style={[styles.bentoSmall, styles.gridItem]} onPress={() => router.push('/projects')}>
                        <FolderOpen size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.gridItemText}>Project Materials</Typography>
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
        paddingTop: spacing.md,
        gap: spacing.md,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    avatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.textTertiary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    largeActionCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.xl,
        backgroundColor: '#FFF0D4', // very light amber tint matching mockup
        minHeight: 180,
    },
    largePlusBtn: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    gridItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.lg,
        minHeight: 140,
        gap: spacing.md,
    },
    gridItemText: {
        textAlign: 'center',
        maxWidth: 100,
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
});
