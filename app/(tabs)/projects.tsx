import { router, useFocusEffect } from 'expo-router';
import { Archive, FolderHeart, MoreVertical, Plus, Trash2 } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { getProjects, Project, saveProject, deleteProject, archiveProject } from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

export default function ProjectsTab() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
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

    useFocusEffect(useCallback(() => { loadProjects(); }, []));

    const handleCreateProject = async () => {
        if (!newProjectName.trim()) { Alert.alert('Error', 'Project name is required.'); return; }
        const newProject: Project = {
            id: `p-${Date.now()}`, name: newProjectName, description: newProjectDesc,
            tags: [], createdAt: Date.now(),
        };
        await saveProject(newProject);
        setNewProjectName(''); setNewProjectDesc(''); setIsCreating(false);
        loadProjects();
    };

    const confirmDelete = (project: Project) => {
        Alert.alert('Delete Project', `Delete "${project.name}" and all its data?`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: async () => {
                await deleteProject(project.id);
                loadProjects();
            }},
        ]);
    };

    const handleArchive = async (project: Project) => {
        if (project.isArchived) { await saveProject({ ...project, isArchived: false }); }
        else { await archiveProject(project.id); }
        loadProjects();
    };

    const renderRight = (project: Project) => (
        <TouchableOpacity
            style={styles.swipeAction}
            onPress={() => confirmDelete(project)}
            activeOpacity={0.8}
        >
            <View style={styles.swipeDeleteBtn}>
                <Trash2 size={22} color="#FFF" />
            </View>
        </TouchableOpacity>
    );

    const renderLeft = (project: Project) => (
        <TouchableOpacity
            style={styles.swipeAction}
            onPress={() => handleArchive(project)}
            activeOpacity={0.8}
        >
            <View style={styles.swipeArchiveBtn}>
                <Archive size={22} color="#FFF" />
            </View>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Typography variant="h2" style={{ flex: 1 }}>{showArchived ? 'Archived' : 'Projects'}</Typography>
                <View style={styles.headerRight}>
                    <View style={styles.toggleRow}>
                        <Button title="Active" variant={!showArchived ? 'primary' : 'ghost'}
                            onPress={() => setShowArchived(false)}
                            style={styles.toggleBtn} textStyle={{ fontSize: 12 }} />
                        <Button title="Archived" variant={showArchived ? 'primary' : 'ghost'}
                            onPress={() => setShowArchived(true)}
                            style={styles.toggleBtn} textStyle={{ fontSize: 12 }} />
                    </View>
                    {!isCreating && (
                        <Button variant="primary" title="" icon={<Plus size={20} color="#FFF" />}
                            onPress={() => setIsCreating(true)} style={styles.addBtn} />
                    )}
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {isCreating && (
                    <Card style={{ marginBottom: spacing.md }}>
                        <Typography variant="h3" style={{ marginBottom: spacing.md }}>New Project</Typography>
                        <TextInput style={styles.input} placeholder="Project Name" value={newProjectName}
                            onChangeText={setNewProjectName} autoFocus placeholderTextColor={colors.textTertiary} />
                        <TextInput style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                            placeholder="Short Description" value={newProjectDesc} onChangeText={setNewProjectDesc}
                            multiline placeholderTextColor={colors.textTertiary} />
                        <View style={{ flexDirection: 'row', gap: spacing.md }}>
                            <Button title="Cancel" variant="ghost" onPress={() => setIsCreating(false)} style={{ flex: 1 }} />
                            <Button title="Create" variant="primary" onPress={handleCreateProject} style={{ flex: 1 }} />
                        </View>
                    </Card>
                )}

                {displayedProjects.length === 0 && !isCreating ? (
                    <View style={styles.empty}>
                        <FolderHeart size={48} color={colors.border} />
                        <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                            {showArchived ? 'No archived projects.' : 'No projects yet. Tap + to create one.'}
                        </Typography>
                    </View>
                ) : (
                    displayedProjects.map(project => (
                        <Swipeable key={project.id} friction={2}
                            renderRightActions={() => renderRight(project)}
                            renderLeftActions={() => renderLeft(project)}
                        >
                            <Card style={styles.projectCard} onPress={() => router.push(`/projects/${project.id}`)}>
                                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                                    <View style={{ flex: 1 }}>
                                        <Typography variant="h3">{project.name}</Typography>
                                        {!!project.description && (
                                            <Typography variant="body2" color={colors.textSecondary}
                                                numberOfLines={2} style={{ marginTop: spacing.xs }}>
                                                {project.description}
                                            </Typography>
                                        )}
                                    </View>
                                    <MoreVertical size={20} color={colors.textTertiary} />
                                </View>
                                <View style={styles.cardFooter}>
                                    <View style={styles.tagRow}>
                                        {project.tags?.slice(0, 3).map((tag, i) => (
                                            <View key={i} style={[styles.tagPill, { backgroundColor: colors.tagBg }]}>
                                                <Typography variant="caption" weight="600" color={colors.tagText}>{tag}</Typography>
                                            </View>
                                        ))}
                                    </View>
                                    <Typography variant="caption" color={colors.textTertiary}>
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

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm,
            borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
        headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
        toggleRow: { flexDirection: 'row', backgroundColor: colors.secondary, borderRadius: radius.md,
            padding: 2, overflow: 'hidden' },
        toggleBtn: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minHeight: 0,
            borderRadius: radius.sm },
        addBtn: { width: 36, height: 36, borderRadius: 18, padding: 0, minHeight: 0,
            alignItems: 'center', justifyContent: 'center' },
        container: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xxl },
        input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
            padding: spacing.md, marginBottom: spacing.md, color: colors.text, backgroundColor: colors.background },
        projectCard: { marginBottom: 0 },
        cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
            marginTop: spacing.md },
        tagRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', flex: 1 },
        tagPill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.full },
        empty: { padding: spacing.xl, alignItems: 'center', marginTop: spacing.xl },
        swipeAction: {
            width: 72,
            justifyContent: 'center',
            alignItems: 'center',
        },
        swipeDeleteBtn: {
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.danger,
            alignItems: 'center',
            justifyContent: 'center',
        },
        swipeArchiveBtn: {
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
        },
    });
