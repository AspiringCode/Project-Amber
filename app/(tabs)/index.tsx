import { router, useFocusEffect } from 'expo-router';
import { Bell, BookOpen, FolderOpen, FolderHeart, Menu, Plus, User } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';
import { getProjects, getSessions } from '../../src/store/storage';

export default function HomeDashboard() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [sessionCount, setSessionCount] = useState(0);
    const [projectCount, setProjectCount] = useState(0);

    useFocusEffect(
        useCallback(() => {
            (async () => {
                const [sessions, projects] = await Promise.all([getSessions(), getProjects()]);
                setSessionCount(sessions.length);
                setProjectCount(projects.filter(p => !p.isArchived).length);
            })();
        }, [])
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Menu size={24} color={colors.text} />
                    </TouchableOpacity>
                    <View style={styles.headerRight}>
                        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Bell size={24} color={colors.text} />
                        </TouchableOpacity>
                        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                            <User size={16} color="#FFF" />
                        </View>
                    </View>
                </View>

                {/* Hero Card */}
                <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.heroCard, { backgroundColor: colors.heroBg }]}
                    onPress={() => router.push('/session/capture' as any)}
                >
                    <Typography variant="h2" style={{ width: '60%', color: colors.text }}>
                        Start New Documentation Session
                    </Typography>
                    <View style={[styles.heroPlus, { backgroundColor: colors.primary }]}>
                        <Plus size={32} color="#FFF" />
                    </View>
                </TouchableOpacity>

                {/* 2x2 Bento Grid */}
                <View style={styles.bentoRow}>
                    <Card style={styles.bentoCard} onPress={() => router.push('/session/capture' as any)}>
                        <Plus size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.bentoLabel}>New Session</Typography>
                        {sessionCount > 0 && (
                            <Typography variant="caption" color={colors.textSecondary}>{sessionCount} total saved</Typography>
                        )}
                    </Card>
                    <Card style={styles.bentoCard} onPress={() => router.push('/(tabs)/projects')}>
                        <FolderHeart size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.bentoLabel}>My Projects</Typography>
                        {projectCount > 0 && (
                            <Typography variant="caption" color={colors.textSecondary}>{projectCount} active</Typography>
                        )}
                    </Card>
                </View>
                <View style={styles.bentoRow}>
                    <Card style={styles.bentoCard} onPress={() => router.push('/templates')}>
                        <BookOpen size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.bentoLabel}>Document Templates</Typography>
                    </Card>
                    <Card style={styles.bentoCard} onPress={() => router.push('/(tabs)/projects')}>
                        <FolderOpen size={32} color={colors.primary} />
                        <Typography variant="body1" weight="600" style={styles.bentoLabel}>Project Materials</Typography>
                    </Card>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
        header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
        headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
        avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
        heroCard: {
            borderRadius: 24,
            padding: spacing.xl,
            minHeight: 180,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        heroPlus: {
            width: 68,
            height: 68,
            borderRadius: 34,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#F59E0B',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.4,
            shadowRadius: 10,
            elevation: 8,
        },
        bentoRow: { flexDirection: 'row', gap: spacing.md },
        bentoCard: {
            flex: 1,
            minHeight: 150,
            alignItems: 'flex-start',
            justifyContent: 'flex-end',
            gap: spacing.sm,
        },
        bentoLabel: { textAlign: 'left' },
    });
