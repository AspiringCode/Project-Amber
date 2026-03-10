import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { getProjects, Project, saveProject } from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

export default function ProjectsScreen() {
    const { selectMode } = useLocalSearchParams<{ selectMode?: string }>();
    const isSelectMode = selectMode === 'true';

    const [projects, setProjects] = useState<Project[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectDesc, setNewProjectDesc] = useState('');

    const loadProjects = async () => {
        const list = await getProjects();
        setProjects(list.sort((a, b) => b.createdAt - a.createdAt));
    };

    useFocusEffect(
        useCallback(() => {
            loadProjects();
        }, [])
    );

    const handleCreateProject = async () => {
        if (!newProjectName.trim()) {
            Alert.alert('Error', 'Project name cannot be empty');
            return;
        }
        const newProject: Project = {
            id: `p-${Date.now()}`,
            name: newProjectName,
            description: newProjectDesc,
            tags: [],
            createdAt: Date.now(),
        };
        await saveProject(newProject);
        setNewProjectName('');
        setNewProjectDesc('');
        setIsCreating(false);
        loadProjects();

        // Automatically select the new project if in select mode
        if (isSelectMode) {
            router.push(`/session/capture?projectId=${newProject.id}`);
        }
    };

    const handleProjectPress = (project: Project) => {
        if (isSelectMode) {
            router.push(`/session/capture?projectId=${project.id}`);
        } else {
            router.push(`/projects/${project.id}`);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button
                    variant="ghost"
                    title=""
                    icon={<ArrowLeft size={24} color={colors.text} />}
                    onPress={() => router.back()}
                    style={{ paddingHorizontal: 0 }}
                />
                <Typography variant="h2">
                    {isSelectMode ? 'Select Project' : 'Projects'}
                </Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {isCreating ? (
                    <Card style={styles.createCard}>
                        <Typography variant="h3" style={{ marginBottom: spacing.md }}>New Project</Typography>
                        <TextInput
                            style={styles.input}
                            placeholder="Project Name"
                            value={newProjectName}
                            onChangeText={setNewProjectName}
                            placeholderTextColor={colors.textTertiary}
                        />
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="Short Description"
                            value={newProjectDesc}
                            onChangeText={setNewProjectDesc}
                            multiline
                            placeholderTextColor={colors.textTertiary}
                        />
                        <View style={styles.createActions}>
                            <Button title="Cancel" variant="ghost" onPress={() => setIsCreating(false)} style={{ flex: 1 }} />
                            <Button title="Save" variant="primary" onPress={handleCreateProject} style={{ flex: 1 }} />
                        </View>
                    </Card>
                ) : (
                    <Button
                        title="Create New Project"
                        icon={<Plus size={20} color={colors.primaryText} />}
                        onPress={() => setIsCreating(true)}
                        style={{ marginBottom: spacing.lg }}
                    />
                )}

                {projects.map(project => (
                    <Card key={project.id} style={styles.projectCard} onPress={() => handleProjectPress(project)}>
                        <Typography variant="h3">{project.name}</Typography>
                        {project.description ? (
                            <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                                {project.description}
                            </Typography>
                        ) : null}
                    </Card>
                ))}

                {!isCreating && projects.length === 0 && (
                    <View style={styles.emptyState}>
                        <Typography variant="body1" color={colors.textSecondary}>No projects found.</Typography>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        gap: spacing.sm,
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    container: {
        padding: spacing.md,
        gap: spacing.md,
    },
    createCard: {
        marginBottom: spacing.md,
    },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.sm,
        padding: spacing.md,
        marginBottom: spacing.md,
        color: colors.text,
    },
    textArea: {
        minHeight: 80,
        textAlignVertical: 'top',
    },
    createActions: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    projectCard: {
        marginBottom: spacing.xs,
    },
    emptyState: {
        padding: spacing.xl,
        alignItems: 'center',
    },
});
