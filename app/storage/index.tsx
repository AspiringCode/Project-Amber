import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, ChevronDown, ChevronRight, Folder, Search, Trash2 } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import {
    deleteProject,
    deleteSession,
    getEntries,
    getProjects,
    getSessions,
    type Project,
    type Session,
    type SessionEntry,
} from '../../src/store/storage';

type ProjectRow = Project & {
    sessionCount: number;
    entryCount: number;
};

type SessionRow = Session & {
    projectName: string;
    entryCount: number;
    entries: SessionEntry[];
};

export default function StorageManagerScreen() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    const [query, setQuery] = useState('');
    const [projects, setProjects] = useState<ProjectRow[]>([]);
    const [sessions, setSessions] = useState<SessionRow[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [expandedSessionIds, setExpandedSessionIds] = useState<string[]>([]);

    const loadData = useCallback(async () => {
        const [allProjects, allSessions, allEntries] = await Promise.all([
            getProjects(),
            getSessions(),
            getEntries(),
        ]);

        const projectNameMap = new Map(allProjects.map(project => [project.id, project.name]));

        const projectRows = allProjects
            .map(project => ({
                ...project,
                sessionCount: allSessions.filter(session => session.projectId === project.id).length,
                entryCount: allEntries.filter(entry => entry.projectId === project.id).length,
            }))
            .sort((a, b) => b.createdAt - a.createdAt);

        const sessionRows = allSessions
            .map(session => ({
                ...session,
                projectName: projectNameMap.get(session.projectId) ?? 'Unknown Project',
                entryCount: allEntries.filter(entry => entry.sessionId === session.id).length,
                entries: allEntries
                    .filter(entry => entry.sessionId === session.id)
                    .sort((a, b) => a.timestamp - b.timestamp),
            }))
            .sort((a, b) => b.createdAt - a.createdAt);

        setProjects(projectRows);
        setSessions(sessionRows);
    }, []);

    useFocusEffect(useCallback(() => {
        loadData();
    }, [loadData]));

    const normalizedQuery = query.trim().toLowerCase();

    const filteredProjects = projects.filter(project => {
        if (!normalizedQuery) return true;

        return [
            project.name,
            project.description ?? '',
            project.tags.join(' '),
        ].join(' ').toLowerCase().includes(normalizedQuery);
    });

    const filteredSessions = sessions.filter(session => {
        if (!normalizedQuery) return true;

        return [
            session.title,
            session.projectName,
            new Date(session.createdAt).toLocaleDateString(),
            session.entries.map(entry => {
                if (entry.type === 'note') return entry.text;
                if (entry.type === 'audio') return `${entry.label || ''} ${entry.transcript || ''}`;
                return entry.label || entry.type;
            }).join(' '),
        ].join(' ').toLowerCase().includes(normalizedQuery);
    });

    const toggleSessionExpanded = (sessionId: string) => {
        setExpandedSessionIds(current =>
            current.includes(sessionId)
                ? current.filter(id => id !== sessionId)
                : [...current, sessionId]
        );
    };

    const confirmDeleteProject = (project: ProjectRow) => {
        Alert.alert(
            'Delete Project',
            `Delete "${project.name}" and all of its sessions, entries, materials, and media files?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setBusyId(project.id);
                        try {
                            await deleteProject(project.id);
                            await loadData();
                        } finally {
                            setBusyId(null);
                        }
                    },
                },
            ]
        );
    };

    const confirmDeleteSession = (session: SessionRow) => {
        Alert.alert(
            'Delete Session',
            `Delete "${session.title}" from ${session.projectName} and remove its saved entries and media files?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setBusyId(session.id);
                        try {
                            await deleteSession(session.id);
                            await loadData();
                        } finally {
                            setBusyId(null);
                        }
                    },
                },
            ]
        );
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
                    <Typography variant="h3">Storage Manager</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        Delete content by project or by session details.
                    </Typography>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <Card style={styles.searchCard}>
                    <View style={styles.searchRow}>
                        <Search size={18} color={colors.textTertiary} />
                        <TextInput
                            value={query}
                            onChangeText={setQuery}
                            placeholder="Search by project, session, tag, or date"
                            placeholderTextColor={colors.textTertiary}
                            style={styles.searchInput}
                        />
                    </View>
                </Card>

                <View style={styles.section}>
                    <Typography variant="h3">Projects</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        Delete an entire project and everything under it.
                    </Typography>

                    {filteredProjects.length === 0 ? (
                        <Card style={styles.emptyCard}>
                            <Typography variant="body2" color={colors.textSecondary}>
                                No matching projects.
                            </Typography>
                        </Card>
                    ) : (
                        filteredProjects.map(project => (
                            <Card key={project.id} style={styles.itemCard}>
                                <View style={styles.itemHeader}>
                                    <View style={{ flex: 1 }}>
                                        <Typography variant="h3">{project.name}</Typography>
                                        {project.description ? (
                                            <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                                                {project.description}
                                            </Typography>
                                        ) : null}
                                    </View>
                                    <Button
                                        title=""
                                        variant="danger"
                                        icon={<Trash2 size={18} color="#FFFFFF" />}
                                        onPress={() => confirmDeleteProject(project)}
                                        loading={busyId === project.id}
                                        disabled={busyId !== null}
                                        style={styles.iconButton}
                                    />
                                </View>

                                <View style={styles.metaRow}>
                                    <View style={styles.metaBadge}>
                                        <Folder size={14} color={colors.secondaryText} />
                                        <Typography variant="caption" color={colors.secondaryText}>
                                            {`${project.sessionCount} sessions`}
                                        </Typography>
                                    </View>
                                    <View style={styles.metaBadge}>
                                        <Typography variant="caption" color={colors.secondaryText}>
                                            {`${project.entryCount} entries`}
                                        </Typography>
                                    </View>
                                    <View style={styles.metaBadge}>
                                        <Typography variant="caption" color={colors.secondaryText}>
                                            {new Date(project.createdAt).toLocaleDateString()}
                                        </Typography>
                                    </View>
                                </View>
                            </Card>
                        ))
                    )}
                </View>

                <View style={styles.section}>
                    <Typography variant="h3">Sessions</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        Delete a single session using its title, project, date, or entry count.
                    </Typography>

                    {filteredSessions.length === 0 ? (
                        <Card style={styles.emptyCard}>
                            <Typography variant="body2" color={colors.textSecondary}>
                                No matching sessions.
                            </Typography>
                        </Card>
                    ) : (
                        filteredSessions.map(session => (
                            <Card key={session.id} style={styles.itemCard}>
                                <View style={styles.itemHeader}>
                                    <TouchableOpacity
                                        style={styles.sessionSummaryButton}
                                        activeOpacity={0.8}
                                        onPress={() => toggleSessionExpanded(session.id)}
                                    >
                                        {expandedSessionIds.includes(session.id) ? (
                                            <ChevronDown size={18} color={colors.textSecondary} />
                                        ) : (
                                            <ChevronRight size={18} color={colors.textSecondary} />
                                        )}
                                        <View style={{ flex: 1 }}>
                                            <Typography variant="h3">{session.title}</Typography>
                                            <Typography variant="body2" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                                                {session.projectName}
                                            </Typography>
                                        </View>
                                    </TouchableOpacity>
                                    <Button
                                        title=""
                                        variant="danger"
                                        icon={<Trash2 size={18} color="#FFFFFF" />}
                                        onPress={() => confirmDeleteSession(session)}
                                        loading={busyId === session.id}
                                        disabled={busyId !== null}
                                        style={styles.iconButton}
                                    />
                                </View>

                                <View style={styles.metaRow}>
                                    <View style={styles.metaBadge}>
                                        <Typography variant="caption" color={colors.secondaryText}>
                                            {new Date(session.createdAt).toLocaleString()}
                                        </Typography>
                                    </View>
                                    <View style={styles.metaBadge}>
                                        <Typography variant="caption" color={colors.secondaryText}>
                                            {`${session.entryCount} entries`}
                                        </Typography>
                                    </View>
                                </View>

                                {expandedSessionIds.includes(session.id) ? (
                                    <View style={styles.dropdownSection}>
                                        <Typography variant="caption" weight="600" color={colors.textSecondary}>
                                            Session Contents
                                        </Typography>
                                        {session.entries.length === 0 ? (
                                            <Typography variant="body2" color={colors.textSecondary}>
                                                No saved entries in this session.
                                            </Typography>
                                        ) : (
                                            session.entries.map(entry => (
                                                <View key={entry.id} style={styles.dropdownItem}>
                                                    <Typography variant="caption" weight="600" color={colors.accent}>
                                                        {`${entry.type.toUpperCase()} • ${new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                                                    </Typography>
                                                    <Typography variant="body2" color={colors.textSecondary}>
                                                        {entry.type === 'note'
                                                            ? entry.text
                                                            : entry.type === 'audio'
                                                                ? entry.transcript || entry.label || 'Voice note'
                                                                : entry.label || 'Visual capture'}
                                                    </Typography>
                                                </View>
                                            ))
                                        )}
                                    </View>
                                ) : null}
                            </Card>
                        ))
                    )}
                </View>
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
            gap: spacing.sm,
            padding: spacing.md,
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        container: {
            padding: spacing.md,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
        },
        searchCard: {
            padding: spacing.md,
        },
        searchRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: colors.secondary,
            borderRadius: radius.sm,
            paddingHorizontal: spacing.md,
        },
        searchInput: {
            flex: 1,
            minHeight: 48,
            color: colors.text,
        },
        section: {
            gap: spacing.sm,
        },
        emptyCard: {
            paddingVertical: spacing.md,
        },
        itemCard: {
            gap: spacing.sm,
        },
        itemHeader: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.md,
        },
        sessionSummaryButton: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
        },
        metaRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
        },
        metaBadge: {
            backgroundColor: colors.secondary,
            borderRadius: radius.full,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
        },
        dropdownSection: {
            marginTop: spacing.sm,
            paddingTop: spacing.sm,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            gap: spacing.sm,
        },
        dropdownItem: {
            padding: spacing.sm,
            borderRadius: radius.sm,
            backgroundColor: colors.secondary,
            gap: spacing.xs,
        },
        iconButton: {
            width: 42,
            height: 42,
            minHeight: 0,
            paddingHorizontal: 0,
            paddingVertical: 0,
            borderRadius: 21,
        },
    });
