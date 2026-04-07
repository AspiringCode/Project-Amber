import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Archive, ArrowLeft, FolderHeart, MoreVertical, Plus, Trash2 } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { getProjects, Project, saveProject, deleteProject, archiveProject } from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

export default function ProjectsScreen() {
    const { selectMode } = useLocalSearchParams<{ selectMode?: string }>();
    const isSelectMode = selectMode === 'true';

    const [allProjects, setAllProjects] = useState<Project[]>([]);
    const [showArchived, setShowArchived] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectDesc, setNewProjectDesc] = useState('');

    const loadProjects = async () => {
        const list = await getProjects();
        setAllProjects(list.sort((a, b) => b.createdAt - a.createdAt));
    };

    const displayedProjects = allProjects.filter(p => !!p.isArchived === showArchived);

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
            router.push(`/projects/${newProject.id}?selectMode=true`);
        }
    };

    const handleProjectPress = (project: Project) => {
        if (isSelectMode) {
            router.push(`/projects/${project.id}?selectMode=true`);
        } else {
            router.push(`/projects/${project.id}`);
        }
    };

    const confirmDelete = (project: Project) => {
        Alert.alert(
            "Delete Project",
            `Are you sure you want to delete "${project.name}"? This will delete all attached media and notes.`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        await deleteProject(project.id);
                        Alert.alert("Deleted", "Project was deleted. Undo?", [
                             { text: "Undo", onPress: () => saveProject(project).then(loadProjects) },
                             { text: "Dismiss", style: "cancel", onPress: loadProjects }
                        ]);
                    }
                }
            ]
        );
    };

    const handleArchive = async (project: Project) => {
        if (project.isArchived) {
            await saveProject({ ...project, isArchived: false });
        } else {
            await archiveProject(project.id);
        }
        loadProjects();
    };

    const renderRightActions = (project: Project) => (
        <View style={styles.deleteAction}>
            <Button
                variant="danger"
                title=""
                icon={<Trash2 size={24} color="#FFF" />}
                onPress={() => confirmDelete(project)}
                style={styles.actionButton}
            />
        </View>
    );

    const renderLeftActions = (project: Project) => (
        <View style={styles.archiveAction}>
            <Button
                variant={project.isArchived ? "secondary" : "primary"}
                title=""
                icon={<Archive size={24} color={project.isArchived ? colors.primaryText : "#FFF"} />}
                onPress={() => handleArchive(project)}
                style={{ ...styles.actionButton, backgroundColor: project.isArchived ? colors.border : undefined }}
            />
        </View>
    );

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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Typography variant="h2">
                        {isSelectMode ? 'Select Project' : (showArchived ? 'Archived' : 'Projects')}
                    </Typography>
                    {!isSelectMode && (
                        <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 2, overflow: 'hidden' }}>
                            <Button 
                                title="Active" 
                                variant={!showArchived ? "primary" : "ghost"} 
                                onPress={() => setShowArchived(false)}
                                style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minHeight: 0, borderRadius: radius.sm }}
                                textStyle={{ fontSize: 12, color: !showArchived ? '#FFF' : colors.textSecondary }}
                            />
                            <Button 
                                title="Archived" 
                                variant={showArchived ? "primary" : "ghost"} 
                                onPress={() => setShowArchived(true)}
                                style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minHeight: 0, borderRadius: radius.sm }}
                                textStyle={{ fontSize: 12, color: showArchived ? '#FFF' : colors.textSecondary }}
                            />
                        </View>
                    )}
                </View>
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

                {displayedProjects.length === 0 && !isCreating ? (
                    <View style={styles.emptyState}>
                        <FolderHeart size={48} color={colors.border} style={{ marginBottom: spacing.sm }} />
                        <Typography variant="body1" color={colors.textSecondary}>
                            {showArchived ? "No archived projects." : "No projects yet."}
                        </Typography>
                    </View>
                ) : (
                    displayedProjects.map(project => (
                        <Swipeable
                            key={project.id}
                            renderRightActions={() => renderLeftActions(project)}
                            renderLeftActions={() => renderRightActions(project)}
                            friction={2}
                        >
                            <Card style={styles.projectCard} onPress={() => handleProjectPress(project)}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <Typography variant="h3" style={{ flex: 1 }}>{project.name}</Typography>
                                    <MoreVertical size={20} color={colors.textTertiary} />
                                </View>
                                {project.description ? (
                                    <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs }} numberOfLines={2}>
                                        {project.description}
                                    </Typography>
                                ) : null}
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md }}>
                                    <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', flex: 1 }}>
                                        {project.tags?.slice(0, 3).map((tag, idx) => (
                                            <View key={idx} style={{ backgroundColor: '#FEF3C7', paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm }}>
                                                <Typography variant="caption" weight="600" color={colors.accent}>{tag}</Typography>
                                            </View>
                                        ))}
                                    </View>
                                    <Typography variant="caption" color={colors.textTertiary} style={{ marginLeft: spacing.sm }}>
                                        Created {new Date(project.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                    </Typography>
                                </View>
                            </Card>
                        </Swipeable>
                    ))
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
    deleteAction: {
        justifyContent: 'center',
        alignItems: 'flex-end',
        width: 80,
        height: '100%',
        paddingRight: spacing.sm,
    },
    archiveAction: {
        justifyContent: 'center',
        alignItems: 'flex-start',
        width: 80,
        height: '100%',
        paddingLeft: spacing.sm,
    },
    actionButton: {
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 0,
    }
});
