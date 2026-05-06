import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, CheckCircle2, FolderOpen, Plus } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { enqueueSummary, hasGeneratableContent } from '../../src/api/summaryQueue';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import {
    CaptureDraft,
    defaultTemplates,
    discardCaptureDraft,
    finalizeCaptureDraft,
    getCaptureDraft,
    getEntriesForSession,
    getProjects,
    Project,
    saveAmbientRecording,
    saveProject,
    Session,
} from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

type EntryCounts = {
    photo: number;
    video: number;
    audio: number;
    note: number;
};

function countDraftEntries(draft: CaptureDraft | null): EntryCounts {
    const counts: EntryCounts = { photo: 0, video: 0, audio: 0, note: 0 };

    if (!draft) {
        return counts;
    }

    for (const entry of draft.entries) {
        counts[entry.type] += 1;
    }

    return counts;
}

export default function AssignSessionScreen() {
    const { colors, settings } = useAppTheme();
    const styles = createStyles(colors);
    const [draft, setDraft] = useState<CaptureDraft | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
    const [isCreatingProject, setIsCreatingProject] = useState(false);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectDesc, setNewProjectDesc] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const loadData = useCallback(async () => {
        const [savedDraft, allProjects] = await Promise.all([
            getCaptureDraft(),
            getProjects(),
        ]);

        const activeProjects = allProjects
            .filter(project => !project.isArchived)
            .sort((a, b) => b.createdAt - a.createdAt);

        setDraft(savedDraft);
        setProjects(activeProjects);
        setSelectedProjectId(savedDraft?.projectId ?? activeProjects[0]?.id ?? null);
    }, []);

    useFocusEffect(useCallback(() => {
        void loadData();
    }, [loadData]));

    const counts = useMemo(() => countDraftEntries(draft), [draft]);

    const startBackgroundSummary = (session: Session) => {
        if (!settings.aiEnabled || !defaultTemplates[0]) {
            return;
        }

        void (async () => {
            const savedEntries = await getEntriesForSession(session.id);
            if (!hasGeneratableContent(savedEntries)) {
                return;
            }
            await enqueueSummary({
                session,
                entries: savedEntries,
                template: defaultTemplates[0],
            });
        })().catch(error => {
            console.warn('Background summary request failed', error);
        });
    };

    const handleSaveSession = async () => {
        if (!draft) {
            Alert.alert('No Draft Found', 'Start a documentation session before assigning it to a project.');
            return;
        }

        setIsSaving(true);

        try {
            let projectId = selectedProjectId;

            if (isCreatingProject) {
                if (!newProjectName.trim()) {
                    Alert.alert('Project Name Required', 'Enter a project name before saving this session.');
                    setIsSaving(false);
                    return;
                }

                const newProject: Project = {
                    id: `p-${Date.now()}`,
                    name: newProjectName.trim(),
                    description: newProjectDesc.trim() || undefined,
                    tags: [],
                    createdAt: Date.now(),
                };

                await saveProject(newProject);
                projectId = newProject.id;
            }

            if (!projectId) {
                Alert.alert('Select a Project', 'Choose an existing project or create a new one before saving.');
                setIsSaving(false);
                return;
            }

            const session = await finalizeCaptureDraft(draft, projectId);
            if (draft.ambientRecording) {
                await saveAmbientRecording(session.id, draft.ambientRecording);
            }
            startBackgroundSummary(session);
            const fromPlusFlow = !draft.projectId;
            router.replace(`/session/${session.id}${fromPlusFlow ? '?fromPlusFlow=true' : ''}` as any);
        } catch (error) {
            console.error('Could not finalize capture draft', error);
            Alert.alert('Save Failed', 'The session could not be saved. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDiscardDraft = () => {
        Alert.alert('Discard Draft Session', 'Delete this unfinished documentation session?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Discard',
                style: 'destructive',
                onPress: async () => {
                    await discardCaptureDraft();
                    router.replace('/(tabs)/projects' as any);
                },
            },
        ]);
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
                <View style={{ flex: 1 }}>
                    <Typography variant="h3">Save Session</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        Choose a project after documenting
                    </Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {!draft ? (
                    <Card>
                        <Typography variant="h3" style={{ marginBottom: spacing.xs }}>
                            No Draft Session
                        </Typography>
                        <Typography variant="body2" color={colors.textSecondary}>
                            Start a documentation session from the center plus button first.
                        </Typography>
                    </Card>
                ) : (
                    <>
                        <Card style={styles.summaryCard}>
                            <Typography variant="h3">{draft.title}</Typography>
                            <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                                {draft.entries.length} entries captured on {new Date(draft.createdAt).toLocaleDateString()}
                            </Typography>
                            <View style={styles.badgeRow}>
                                {counts.photo > 0 && (
                                    <View style={styles.badge}>
                                        <Typography variant="caption" weight="600" color={colors.tagText}>
                                            {counts.photo} Photos
                                        </Typography>
                                    </View>
                                )}
                                {counts.video > 0 && (
                                    <View style={styles.badge}>
                                        <Typography variant="caption" weight="600" color={colors.tagText}>
                                            {counts.video} Videos
                                        </Typography>
                                    </View>
                                )}
                                {counts.audio > 0 && (
                                    <View style={styles.badge}>
                                        <Typography variant="caption" weight="600" color={colors.tagText}>
                                            {counts.audio} Audio
                                        </Typography>
                                    </View>
                                )}
                                {counts.note > 0 && (
                                    <View style={styles.badge}>
                                        <Typography variant="caption" weight="600" color={colors.tagText}>
                                            {counts.note} Notes
                                        </Typography>
                                    </View>
                                )}
                            </View>
                        </Card>

                        <View style={styles.sectionHeader}>
                            <Typography variant="h3">Choose Existing Project</Typography>
                        </View>

                        {projects.length === 0 ? (
                            <Card>
                                <Typography variant="body2" color={colors.textSecondary}>
                                    No active projects yet. Create one below to save this session.
                                </Typography>
                            </Card>
                        ) : (
                            projects.map(project => {
                                const isSelected = selectedProjectId === project.id && !isCreatingProject;
                                return (
                                    <TouchableOpacity
                                        key={project.id}
                                        activeOpacity={0.8}
                                        onPress={() => {
                                            setSelectedProjectId(project.id);
                                            setIsCreatingProject(false);
                                        }}
                                    >
                                        <Card style={[
                                            styles.projectCard,
                                            isSelected && { borderColor: colors.primary, borderWidth: 2 },
                                        ]}>
                                            <View style={styles.projectRow}>
                                                <View style={{ flex: 1 }}>
                                                    <Typography variant="h3">{project.name}</Typography>
                                                    {!!project.description && (
                                                        <Typography
                                                            variant="body2"
                                                            color={colors.textSecondary}
                                                            style={{ marginTop: spacing.xs }}
                                                        >
                                                            {project.description}
                                                        </Typography>
                                                    )}
                                                </View>
                                                {isSelected ? (
                                                    <CheckCircle2 size={22} color={colors.primary} />
                                                ) : (
                                                    <FolderOpen size={22} color={colors.textTertiary} />
                                                )}
                                            </View>
                                        </Card>
                                    </TouchableOpacity>
                                );
                            })
                        )}

                        <TouchableOpacity
                            style={styles.createRow}
                            activeOpacity={0.8}
                            onPress={() => {
                                setIsCreatingProject(prev => !prev);
                                setSelectedProjectId(null);
                            }}
                        >
                            <Plus size={18} color={colors.primary} />
                            <Typography variant="body1" weight="600" color={colors.primary}>
                                {isCreatingProject ? 'Hide New Project Form' : 'Create New Project'}
                            </Typography>
                        </TouchableOpacity>

                        {isCreatingProject && (
                            <Card>
                                <Typography variant="h3" style={{ marginBottom: spacing.md }}>
                                    New Project
                                </Typography>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Project Name"
                                    value={newProjectName}
                                    onChangeText={setNewProjectName}
                                    placeholderTextColor={colors.textTertiary}
                                />
                                <TextInput
                                    style={[styles.input, styles.multilineInput]}
                                    placeholder="Short Description"
                                    value={newProjectDesc}
                                    onChangeText={setNewProjectDesc}
                                    multiline
                                    placeholderTextColor={colors.textTertiary}
                                />
                            </Card>
                        )}

                        <Button
                            title="Save Session"
                            variant="primary"
                            onPress={() => void handleSaveSession()}
                            loading={isSaving}
                            style={styles.saveButton}
                        />

                        <Button
                            title="Discard Draft"
                            variant="ghost"
                            onPress={handleDiscardDraft}
                        />
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: {
            flex: 1,
            backgroundColor: colors.background,
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            padding: spacing.md,
            gap: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
        },
        container: {
            padding: spacing.md,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
        },
        summaryCard: {
            marginBottom: spacing.sm,
        },
        badgeRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.xs,
            marginTop: spacing.md,
        },
        badge: {
            backgroundColor: colors.tagBg,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            borderRadius: radius.full,
        },
        sectionHeader: {
            marginTop: spacing.sm,
        },
        projectCard: {
            marginBottom: spacing.sm,
        },
        projectRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
        },
        createRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            marginTop: spacing.sm,
            marginBottom: spacing.sm,
        },
        input: {
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.sm,
            padding: spacing.md,
            marginBottom: spacing.md,
            color: colors.text,
            backgroundColor: colors.background,
        },
        multilineInput: {
            minHeight: 72,
            textAlignVertical: 'top',
        },
        saveButton: {
            marginTop: spacing.md,
            borderRadius: radius.full,
        },
    });
