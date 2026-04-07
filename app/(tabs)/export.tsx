import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Share2 } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';
import { getProjects, Project } from '../../src/store/storage';

export default function ExportTab() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [projects, setProjects] = useState<Project[]>([]);

    useFocusEffect(useCallback(() => {
        getProjects().then(list =>
            setProjects(list.filter(p => !p.isArchived).sort((a, b) => b.createdAt - a.createdAt))
        );
    }, []));

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Typography variant="h2">Export Options</Typography>
                <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: 4 }}>
                    Select a project to export
                </Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {projects.length === 0 ? (
                    <View style={styles.empty}>
                        <Share2 size={48} color={colors.border} />
                        <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                            No projects yet.
                        </Typography>
                    </View>
                ) : (
                    projects.map(project => (
                        <Card
                            key={project.id}
                            style={styles.projectCard}
                            onPress={() => router.push(`/export/${project.id}` as any)}
                        >
                            <Typography variant="h3">{project.name}</Typography>
                            {!!project.description && (
                                <Typography
                                    variant="body2"
                                    color={colors.textSecondary}
                                    numberOfLines={2}
                                    style={{ marginTop: 4 }}
                                >
                                    {project.description}
                                </Typography>
                            )}
                            <Typography variant="caption" color={colors.textTertiary} style={{ marginTop: spacing.sm }}>
                                {new Date(project.createdAt).toLocaleDateString('en-US', {
                                    month: 'short', day: 'numeric', year: 'numeric',
                                })}
                            </Typography>
                        </Card>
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
            paddingBottom: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
        },
        container: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xxl },
        projectCard: { marginBottom: 0 },
        empty: { padding: spacing.xl, alignItems: 'center', marginTop: spacing.xl },
    });
