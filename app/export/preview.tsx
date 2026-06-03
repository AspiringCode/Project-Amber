import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { ArrowLeft, Send } from 'lucide-react-native';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { buildProjectExportFileName, buildProjectExportMarkdown, SessionExportGroup } from '../../src/export/projectExport';
import { shareSavedExport } from '../../src/export/shareSavedExport';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import {
    getEntriesForSession,
    getProjectById,
    getSessionsForProject,
    getUserTemplates,
    Project,
    saveSavedExport,
    UserTemplate,
} from '../../src/store/storage';

const BUILT_IN_FORMAT_TEMPLATES = [
    { id: 'research-progress', name: 'Research Progress' },
    { id: 'competition-log', name: 'Competition Log' },
    { id: 'engineering-journal', name: 'Engineering Journal' },
    { id: 'field-report', name: 'Field Report' },
    { id: 'sprint-log', name: 'Sprint Log' },
    { id: 'raw-export', name: 'Raw Export' },
];

type ResolvedTemplate = UserTemplate | (typeof BUILT_IN_FORMAT_TEMPLATES)[number];

export default function ExportPreviewScreen() {
    const { projectId, sessionIds, mode, templateId } = useLocalSearchParams<{
        projectId: string;
        sessionIds?: string;
        mode?: string;
        templateId: string;
    }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    const [project, setProject] = useState<Project | null>(null);
    const [template, setTemplate] = useState<ResolvedTemplate | null>(null);
    const [sessionGroups, setSessionGroups] = useState<SessionExportGroup[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const [savedFileUri, setSavedFileUri] = useState<string | null>(null);
    const [statusMessage, setStatusMessage] = useState('Loading export preview...');

    useEffect(() => {
        async function loadPreview() {
            if (!projectId) {
                setProject(null);
                setTemplate(null);
                setSessionGroups([]);
                setIsLoading(false);
                setStatusMessage('This export preview is missing project details.');
                return;
            }

            setIsLoading(true);
            setStatusMessage('Loading export preview...');

            const [resolvedProject, projectSessions, userTemplates] = await Promise.all([
                getProjectById(projectId),
                getSessionsForProject(projectId),
                getUserTemplates(),
            ]);

            if (!resolvedProject) {
                setProject(null);
                setTemplate(null);
                setSessionGroups([]);
                setIsLoading(false);
                setStatusMessage('That project could not be found.');
                return;
            }

            const selectedSessionIds = sessionIds
                ? new Set(sessionIds.split(',').filter(Boolean))
                : null;
            const filteredSessions = selectedSessionIds
                ? projectSessions.filter(session => selectedSessionIds.has(session.id))
                : projectSessions;

            const entryGroups = await Promise.all(
                filteredSessions.map(async (session) => ({
                    session,
                    entries: await getEntriesForSession(session.id),
                }))
            );

            const resolvedTemplate =
                BUILT_IN_FORMAT_TEMPLATES.find(item => item.id === templateId) ??
                userTemplates.find(item => item.id === templateId);

            if (!resolvedTemplate) {
                setProject(resolvedProject);
                setTemplate(null);
                setSessionGroups(entryGroups);
                setIsLoading(false);
                setStatusMessage('That export format is no longer available.');
                return;
            }

            setProject(resolvedProject);
            setTemplate(resolvedTemplate);
            setSessionGroups(entryGroups);
            setIsLoading(false);
        }

        loadPreview();
    }, [projectId, sessionIds, templateId, mode]);

    const entryCount = useMemo(
        () => sessionGroups.reduce((total, group) => total + group.entries.length, 0),
        [sessionGroups]
    );

    const previewText = useMemo(() => {
        if (!project || !template) {
            return '';
        }

        return buildProjectExportMarkdown({ project, template, sessionGroups });
    }, [project, template, sessionGroups]);

    const handleExport = async () => {
        if (!project || !template) return;
        if (!FileSystem.documentDirectory) {
            Alert.alert('Export failed', 'Document storage is unavailable on this device.');
            return;
        }

        setIsExporting(true);
        try {
            const exportDirectory = `${FileSystem.documentDirectory}exports/`;
            await FileSystem.makeDirectoryAsync(exportDirectory, { intermediates: true });
            const fileName = buildProjectExportFileName(project.name, template.id);
            const fileUri = `${exportDirectory}${fileName}`;
            await FileSystem.writeAsStringAsync(fileUri, previewText);
            const exportRecord = {
                id: `x-${Date.now()}`,
                projectId: project.id,
                projectName: project.name,
                formatId: template.id,
                formatName: template.name,
                fileName,
                fileUri,
                createdAt: Date.now(),
                sessionCount: sessionGroups.length,
                entryCount,
            };
            await saveSavedExport(exportRecord);
            setSavedFileUri(fileUri);
            Alert.alert(
                'Export Saved',
                'The export is saved in Amber. Use Share / Save to Files to put it somewhere visible.',
                [
                    { text: 'OK', style: 'cancel' },
                    {
                        text: 'Share / Save to Files',
                        onPress: () => void shareSavedExport(exportRecord),
                    },
                ],
            );
        } catch (error) {
            console.error('Failed to export project', error);
            Alert.alert('Export failed', 'Could not save this export file.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerText}>
                    <Typography variant="h3">Preview</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        {template?.name ?? 'Export Preview'}
                    </Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {!project || !template ? (
                    <Card style={styles.stateCard}>
                        <Typography variant="h3" style={styles.stateTitle}>
                            {isLoading ? 'Preparing Preview' : 'Preview Unavailable'}
                        </Typography>
                        <Typography variant="body2" color={colors.textSecondary}>
                            {statusMessage}
                        </Typography>
                    </Card>
                ) : (
                    <>
                        <Card style={styles.metaCard}>
                            <Typography variant="h2" style={styles.projectTitle}>
                                {project.name}
                            </Typography>
                            <Typography variant="body2" color={colors.textSecondary}>
                                {sessionGroups.length} session{sessionGroups.length !== 1 ? 's' : ''}, {entryCount} entr{entryCount !== 1 ? 'ies' : 'y'}
                            </Typography>
                            <View style={styles.metaRow}>
                                <View style={styles.templateBadge}>
                                    <Typography variant="caption" weight="600" color={colors.tagText}>
                                        {template.name}
                                    </Typography>
                                </View>
                            </View>
                            {savedFileUri ? (
                                <Typography variant="caption" color={colors.textSecondary} style={styles.savedPath}>
                                    Saved to {savedFileUri}
                                </Typography>
                            ) : null}
                        </Card>

                        <Card style={styles.previewCard}>
                            <Typography variant="caption" weight="600" color={colors.textTertiary} style={styles.previewLabel}>
                                GENERATED TEXT
                            </Typography>
                            <Typography variant="body2" style={styles.previewText}>
                                {previewText || 'No content to preview.'}
                            </Typography>
                        </Card>
                    </>
                )}
            </ScrollView>

            <View style={styles.footer}>
                <Button
                    title={isExporting ? 'Exporting...' : 'Export'}
                    variant="primary"
                    icon={<Send size={18} color={colors.primaryText} />}
                    onPress={() => void handleExport()}
                    loading={isExporting}
                    disabled={!project || !template || isExporting}
                    style={styles.exportButton}
                />
            </View>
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
            gap: spacing.sm,
            padding: spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        backButton: {
            padding: spacing.xs,
        },
        headerText: {
            flex: 1,
        },
        container: {
            padding: spacing.md,
            paddingBottom: 120,
            gap: spacing.sm,
        },
        metaCard: {
            marginBottom: spacing.sm,
        },
        stateCard: {
            marginBottom: spacing.sm,
        },
        stateTitle: {
            marginBottom: spacing.xs,
        },
        projectTitle: {
            marginBottom: 4,
        },
        metaRow: {
            flexDirection: 'row',
            marginTop: spacing.sm,
        },
        savedPath: {
            marginTop: spacing.sm,
        },
        templateBadge: {
            alignSelf: 'flex-start',
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            borderRadius: radius.full,
            backgroundColor: colors.tagBg,
        },
        previewCard: {
            marginBottom: spacing.sm,
        },
        previewLabel: {
            marginBottom: spacing.sm,
            letterSpacing: 0.6,
        },
        previewText: {
            lineHeight: 22,
            fontFamily: 'monospace',
        },
        footer: {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            padding: spacing.md,
            backgroundColor: colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        exportButton: {
            width: '100%',
            borderRadius: 9999,
        },
    });
