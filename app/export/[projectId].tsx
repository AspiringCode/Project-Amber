import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, List } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import { getProjectById, Project } from '../../src/store/storage';

export default function ProjectExportOptionsScreen() {
    const { projectId } = useLocalSearchParams<{ projectId: string }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [project, setProject] = useState<Project | null>(null);

    useEffect(() => {
        if (projectId) getProjectById(projectId).then(p => setProject(p ?? null));
    }, [projectId]);

    if (!project) return null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Typography variant="h3">Export</Typography>
                    <Typography variant="body2" color={colors.textSecondary}>{project.name}</Typography>
                </View>
            </View>

            <View style={styles.container}>
                <Typography variant="body2" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
                    What would you like to export?
                </Typography>

                <Card
                    style={styles.optionCard}
                    onPress={() => router.push(`/export/formats?projectId=${projectId}&mode=project` as any)}
                >
                    <View style={[styles.iconCircle, { backgroundColor: colors.tagBg }]}>
                        <FileText size={28} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1, marginLeft: spacing.md }}>
                        <Typography variant="h3">Export Whole Project</Typography>
                        <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: 4 }}>
                            Include all sessions and entries
                        </Typography>
                    </View>
                </Card>

                <Card
                    style={styles.optionCard}
                    onPress={() => router.push(`/export/sessions?projectId=${projectId}` as any)}
                >
                    <View style={[styles.iconCircle, { backgroundColor: colors.tagBg }]}>
                        <List size={28} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1, marginLeft: spacing.md }}>
                        <Typography variant="h3">Export Specific Sessions</Typography>
                        <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: 4 }}>
                            Choose which sessions to include
                        </Typography>
                    </View>
                </Card>
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            padding: spacing.md,
            gap: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        backBtn: { padding: spacing.xs },
        container: { padding: spacing.md },
        optionCard: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
        iconCircle: {
            width: 56,
            height: 56,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
        },
    });
