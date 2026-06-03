import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CheckCircle2, Circle, FileText, Link as LinkIcon, PlayCircle, Plus } from 'lucide-react-native';
import React, { useCallback, useState, useEffect } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TabView, TabBar } from 'react-native-tab-view';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { normalizeSessionTitle } from '../../src/session/sessionTitle';
import {
    getEntries,
    MaterialReference,
    Project, Session, Todo,
    getMaterialsForProject,
    getProjectById, getSessionsForProject,
    saveMaterial, updateProjectTodos,
    saveSession, deleteSession, getSessionSizeMb
} from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

function MaterialsRoute({ project, sessions, materials, reload, colors, styles }: any) {
    const [activeChip, setActiveChip] = useState<'Tags' | 'Pages' | 'Notes'>('Tags');
    const [isAddingMaterial, setIsAddingMaterial] = useState(false);
    const [newMaterialTitle, setNewMaterialTitle] = useState('');
    const [newMaterialContent, setNewMaterialContent] = useState('');
    const [sessionSizes, setSessionSizes] = useState<Record<string, number>>({});
    const [renamingSession, setRenamingSession] = useState<Session | null>(null);
    const [renameTitle, setRenameTitle] = useState('');

    useEffect(() => {
        const loadSizes = async () => {
            const sizes: Record<string, number> = {};
            for (const s of sessions) {
                sizes[s.id] = await getSessionSizeMb(s.id);
            }
            setSessionSizes(sizes);
        };
        if (sessions?.length > 0) {
            loadSizes();
        }
    }, [sessions]);

    const handleAddMaterial = async () => {
        if (!newMaterialTitle.trim() || !newMaterialContent.trim()) {
            Alert.alert('Error', 'Please fill in both title and content/link');
            return;
        }
        const mat: MaterialReference = {
            id: `m-${Date.now()}`,
            projectId: project!.id,
            title: newMaterialTitle,
            type: newMaterialContent.startsWith('http') ? 'link' : 'note',
            content: newMaterialContent,
        };
        await saveMaterial(mat);
        setIsAddingMaterial(false);
        setNewMaterialTitle('');
        setNewMaterialContent('');
        reload();
    };

    const openRenameSession = (session: Session) => {
        setRenamingSession(session);
        setRenameTitle(session.title);
    };

    const closeRenameSession = () => {
        setRenamingSession(null);
        setRenameTitle('');
    };

    const handleSaveRename = async () => {
        if (!renamingSession) return;
        const normalizedTitle = normalizeSessionTitle(renameTitle);
        if (!normalizedTitle) {
            Alert.alert('Session Name Required', 'Enter a name before saving this session.');
            return;
        }
        await saveSession({ ...renamingSession, title: normalizedTitle });
        closeRenameSession();
        reload();
    };

    return (
        <>
        <ScrollView contentContainerStyle={styles.container}>
            {/* Sessions Section */}
            <Typography variant="h3" style={styles.sectionTitle}>Sessions</Typography>
            {sessions.length === 0 ? (
                <Typography variant="body2" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
                    No sessions documented yet.
                </Typography>
            ) : (
                sessions.map((session: Session) => (
                    <Card 
                        key={session.id} 
                        style={[styles.itemCard, session.ignored && { opacity: 0.5 }]} 
                        onPress={() => router.push(`/session/${session.id}`)}
                        onLongPress={() => {
                            Alert.alert('Session Options', 'Manage this session', [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                    text: 'Rename Session',
                                    onPress: () => openRenameSession(session),
                                },
                                { 
                                    text: session.ignored ? 'Include in Analysis' : 'Do Not Consider', 
                                    onPress: async () => {
                                        await saveSession({ ...session, ignored: !session.ignored });
                                        reload();
                                    } 
                                },
                                { 
                                    text: 'Delete', 
                                    style: 'destructive', 
                                    onPress: () => {
                                        Alert.alert('Verify', 'Delete session & media?', [
                                            { text: 'Cancel', style: 'cancel' },
                                            { text: 'Delete', style: 'destructive', onPress: async () => {
                                                await deleteSession(session.id);
                                                reload();
                                            }}
                                        ]);
                                    } 
                                }
                            ])
                        }}
                    >
                        <Typography variant="body1" weight="600">
                            {session.title} {session.ignored && "(Ignored)"}
                        </Typography>
                        <Typography variant="caption" color={colors.textSecondary}>
                            {new Date(session.createdAt).toLocaleString()} {sessionSizes[session.id] !== undefined ? ` • ${sessionSizes[session.id].toFixed(2)} MB` : ''}
                        </Typography>
                    </Card>
                ))
            )}

            {/* Materials Section */}
            <View style={styles.sectionHeaderRow}>
                <Typography variant="h3">Materials & References</Typography>
                {!isAddingMaterial && (
                    <Button variant="ghost" title="Add" icon={<Plus size={16} color={colors.primary} />} onPress={() => setIsAddingMaterial(true)} textStyle={{ color: colors.primary }} />
                )}
            </View>

            {/* Filter Chips */}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
                {(['Tags', 'Pages', 'Notes'] as const).map(chip => (
                    <TouchableOpacity
                        key={chip}
                        style={{
                            backgroundColor: activeChip === chip ? colors.primary : colors.card,
                            borderWidth: 1,
                            borderColor: activeChip === chip ? colors.primary : colors.border,
                            paddingHorizontal: spacing.md,
                            paddingVertical: 6,
                            borderRadius: radius.full,
                        }}
                        onPress={() => setActiveChip(chip)}
                    >
                        <Typography variant="caption" weight="600"
                            color={activeChip === chip ? '#FFF' : colors.textSecondary}>
                            {chip}
                        </Typography>
                    </TouchableOpacity>
                ))}
            </View>

            {isAddingMaterial && (
                <Card style={styles.formCard}>
                    <TextInput style={styles.input} placeholder="Material Title (e.g. Pinout Diagram)" value={newMaterialTitle} onChangeText={setNewMaterialTitle} placeholderTextColor={colors.textTertiary} />
                    <TextInput style={[styles.input, { minHeight: 60 }]} placeholder="Link (http...) or Note" value={newMaterialContent} onChangeText={setNewMaterialContent} multiline placeholderTextColor={colors.textTertiary} />
                    <View style={styles.formActions}>
                        <Button title="Cancel" variant="ghost" onPress={() => setIsAddingMaterial(false)} style={{ flex: 1 }} />
                        <Button title="Save Reference" variant="secondary" onPress={handleAddMaterial} style={{ flex: 1 }} />
                    </View>
                </Card>
            )}

            {materials.length === 0 && !isAddingMaterial ? (
                <Typography variant="body2" color={colors.textSecondary}>
                    No materials added.
                </Typography>
            ) : (
                materials.map((mat: MaterialReference) => (
                    <Card key={mat.id} style={styles.itemCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                            {mat.type === 'link' ? <LinkIcon size={16} color={colors.textSecondary} /> : <FileText size={16} color={colors.textSecondary} />}
                            <View style={{ flex: 1 }}>
                                <Typography variant="body1" weight="600">{mat.title}</Typography>
                                <Typography
                                    variant="body2"
                                    color={mat.type === 'link' ? colors.primary : colors.textSecondary}
                                    style={mat.type === 'link' ? { textDecorationLine: 'underline' } : {}}
                                    numberOfLines={1}
                                >
                                    {mat.type === 'link' ? (() => { try { return new URL(mat.content).hostname; } catch { return mat.content; } })() : mat.content}
                                </Typography>
                            </View>
                        </View>
                    </Card>
                ))
            )}
        </ScrollView>
        <Modal
            animationType="fade"
            transparent
            visible={!!renamingSession}
            onRequestClose={closeRenameSession}
        >
            <View style={styles.modalBackdrop}>
                <Card style={styles.renameModal}>
                    <Typography variant="h3">Rename Session</Typography>
                    <Typography variant="caption" color={colors.textSecondary}>
                        Update the name shown in this project and export flows.
                    </Typography>
                    <TextInput
                        value={renameTitle}
                        onChangeText={setRenameTitle}
                        placeholder="Session name"
                        placeholderTextColor={colors.textTertiary}
                        autoCapitalize="sentences"
                        autoCorrect
                        selectTextOnFocus
                        style={styles.renameInput}
                    />
                    <View style={styles.formActions}>
                        <Button title="Cancel" variant="ghost" onPress={closeRenameSession} style={{ flex: 1 }} />
                        <Button title="Save" variant="primary" onPress={() => void handleSaveRename()} style={{ flex: 1 }} />
                    </View>
                </Card>
            </View>
        </Modal>
        </>
    );
}

function PlannerRoute({ project, reload, colors, styles }: any) {
    const [todos, setTodos] = useState<Todo[]>(project.todos || []);
    const [newTodo, setNewTodo] = useState('');

    const saveTodos = async (newTodos: Todo[]) => {
        setTodos(newTodos);
        await updateProjectTodos(project.id, newTodos);
        reload();
    };

    const handleAddTodo = async () => {
        if (!newTodo.trim()) return;
        const item: Todo = { id: `td-${Date.now()}`, text: newTodo.trim(), completed: false };
        await saveTodos([...todos, item]);
        setNewTodo('');
    };

    const toggleTodo = async (id: string) => {
        const updated = todos.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
        await saveTodos(updated);
    };

    const pending = todos.filter(t => !t.completed);
    const completed = todos.filter(t => t.completed);

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <View style={styles.addTodoRow}>
                <TextInput 
                    style={[styles.input, { flex: 1, marginBottom: 0, height: 48 }]} 
                    placeholder="New checklist item..." 
                    value={newTodo} 
                    onChangeText={setNewTodo} 
                    onSubmitEditing={handleAddTodo}
                    placeholderTextColor={colors.textTertiary} 
                />
                <Button variant="primary" title="Add" onPress={handleAddTodo} style={{ height: 48 }} />
            </View>

            <Typography variant="h3" style={{ marginTop: spacing.md, marginBottom: spacing.xs }}>To-Do List</Typography>
            {pending.length === 0 && (
                 <Typography variant="body2" color={colors.textSecondary}>All caught up!</Typography>
            )}
            {pending.map(todo => (
                <TouchableOpacity key={todo.id} style={styles.todoItem} onPress={() => toggleTodo(todo.id)}>
                    <Circle size={24} color={colors.border} style={{ marginRight: spacing.sm }} />
                    <Typography variant="body1">{todo.text}</Typography>
                </TouchableOpacity>
            ))}

            {completed.length > 0 && (
                <>
                    <Typography variant="h3" style={{ marginTop: spacing.lg, marginBottom: spacing.xs }}>Completed</Typography>
                    {completed.map(todo => (
                        <TouchableOpacity key={todo.id} style={[styles.todoItem, { opacity: 0.6 }]} onPress={() => toggleTodo(todo.id)}>
                            <CheckCircle2 size={24} color={colors.success} style={{ marginRight: spacing.sm }} />
                            <Typography variant="body1" style={{ textDecorationLine: 'line-through' }}>{todo.text}</Typography>
                        </TouchableOpacity>
                    ))}
                </>
            )}
        </ScrollView>
    );
}

function VisualizationsRoute({ chartData, project, colors, styles }: any) {
    const maxEntryCount = Math.max(...chartData.map((session: any) => session.entryCount), 1);

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Card style={styles.chartCard}>
                <Typography variant="h3">Timeline Activity</Typography>
                <Typography variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.xl }}>
                    Entry counts across recent sessions
                </Typography>

                <View style={styles.chartContainer}>
                    {chartData.length === 0 ? (
                        <View style={{ height: 150, justifyContent: 'center', alignItems: 'center' }}>
                            <Typography variant="body2" color={colors.textSecondary}>Not enough data to graph.</Typography>
                        </View>
                    ) : (
                        chartData.map((session: { id: string; label: string; entryCount: number }, index: number) => {
                            const chartHeight = Math.max(12, (session.entryCount / maxEntryCount) * 120);
                            return (
                                <View key={session.id} style={styles.barWrapper}>
                                    <Typography variant="caption" color={colors.textSecondary}>
                                        {session.entryCount}
                                    </Typography>
                                    <View style={[styles.bar, { height: chartHeight }]} />
                                    <Typography variant="caption" color={colors.textSecondary} style={{ marginTop: 4, fontSize: 10 }}>
                                        {session.label || `S${index + 1}`}
                                    </Typography>
                                </View>
                            )
                        })
                    )}
                </View>
            </Card>

            <Card style={styles.chartCard}>
                <Typography variant="h3">Completion Ratio</Typography>
                <Typography variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
                    {'To-Dos vs Finished'}
                </Typography>
                <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: project.todos && project.todos.length ? `${(project.todos.filter((t: Todo) => t.completed).length / project.todos.length) * 100}%` : '0%' }]} />
                </View>
                {project.todos && project.todos.length > 0 && (
                    <Typography variant="body2" style={{ textAlign: 'center', marginTop: spacing.sm }}>
                        {project.todos.filter((t: Todo) => t.completed).length} / {project.todos.length} Completed
                    </Typography>
                )}
            </Card>
        </ScrollView>
    );
}


export default function ProjectDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const layout = useWindowDimensions();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    const [project, setProject] = useState<Project | null>(null);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [materials, setMaterials] = useState<MaterialReference[]>([]);
    const [sessionEntryCounts, setSessionEntryCounts] = useState<Record<string, number>>({});

    const [index, setIndex] = useState(0);
    const [routes] = useState([
        { key: 'materials', title: 'Materials' },
        { key: 'planner', title: 'Compass' },
        { key: 'visualizations', title: 'Insights' },
    ]);

    const loadData = useCallback(async () => {
        if (!id) return;
        const p = await getProjectById(id);
        if (p) {
            setProject(p);
            const [s, m, entries] = await Promise.all([
                getSessionsForProject(p.id),
                getMaterialsForProject(p.id),
                getEntries(),
            ]);
            setSessions(s);
            setMaterials(m);

            const counts = entries.reduce<Record<string, number>>((acc, entry) => {
                if (entry.projectId === p.id) {
                    acc[entry.sessionId] = (acc[entry.sessionId] || 0) + 1;
                }
                return acc;
            }, {});
            setSessionEntryCounts(counts);
        }
    }, [id]);

    useFocusEffect(useCallback(() => {
        loadData();
    }, [loadData]));

    const chartData = [...sessions]
        .reverse()
        .slice(-10)
        .map((session, index) => ({
            id: session.id,
            label: `S${index + 1}`,
            entryCount: sessionEntryCounts[session.id] || 0,
        }));

    const renderScene = ({ route }: any) => {
        switch (route.key) {
            case 'materials':
                return <MaterialsRoute project={project} sessions={sessions} materials={materials} reload={loadData} colors={colors} styles={styles} />;
            case 'planner':
                return <PlannerRoute project={project} reload={loadData} colors={colors} styles={styles} />;
            case 'visualizations':
                return <VisualizationsRoute project={project} chartData={chartData} colors={colors} styles={styles} />;
            default:
                return null;
        }
    };

    if (!project) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.header}>
                    <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.back()} style={{ paddingHorizontal: 0 }} />
                    <Typography variant="h2">Project Not Found</Typography>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.back()} style={{ paddingHorizontal: 0 }} />
                <Typography variant="h2">Project Dashboard</Typography>
            </View>

            <View style={{ flex: 1 }}>
                <View style={{ padding: spacing.md }}>
                    <Card style={styles.infoCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="h1" style={{ flex: 1 }}>{project.name}</Typography>
                            <Button
                                variant="primary"
                                title="Record"
                                icon={<PlayCircle size={18} color={colors.primaryText} />}
                                onPress={() => router.push(`/session/capture?projectId=${project.id}`)}
                                style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.full }}
                            />
                        </View>
                        {!!project.description && (
                            <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                                {project.description}
                            </Typography>
                        )}
                        <Button
                            title="Start Capture"
                            icon={<PlayCircle size={20} color={colors.primaryText} />}
                            onPress={() => router.push(`/session/capture?projectId=${project.id}`)}
                            style={{ marginTop: spacing.md }}
                        />
                    </Card>
                </View>

                <TabView
                    navigationState={{ index, routes }}
                    renderScene={renderScene}
                    onIndexChange={setIndex}
                    initialLayout={{ width: layout.width }}
                    renderTabBar={props => (
                        <TabBar
                            {...props}
                            indicatorStyle={{ backgroundColor: colors.primary }}
                            style={{ backgroundColor: colors.card, elevation: 0, borderBottomWidth: 1, borderBottomColor: colors.border }}
                            activeColor={colors.primary}
                            inactiveColor={colors.textSecondary}
                        />
                    )}
                />
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm,
            backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border,
        },
        container: { padding: spacing.md, gap: spacing.md },
        infoCard: { marginBottom: 0 },
        sectionTitle: { marginTop: spacing.sm, marginBottom: spacing.xs },
        sectionHeaderRow: {
            flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
            marginTop: spacing.md, marginBottom: spacing.xs,
        },
        itemCard: { marginBottom: spacing.xs },
        formCard: { marginBottom: spacing.sm, backgroundColor: colors.secondary },
        input: {
            borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
            padding: spacing.md, marginBottom: spacing.md, color: colors.text, backgroundColor: colors.card
        },
        renameInput: {
            borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
            padding: spacing.md, marginVertical: spacing.md, color: colors.text, backgroundColor: colors.card
        },
        formActions: { flexDirection: 'row', gap: spacing.md },
        modalBackdrop: {
            flex: 1,
            justifyContent: 'center',
            padding: spacing.lg,
            backgroundColor: 'rgba(0, 0, 0, 0.55)',
        },
        renameModal: {
            padding: spacing.lg,
        },
        
        addTodoRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
        todoItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
        
        chartCard: { padding: spacing.lg, paddingBottom: spacing.xl },
        chartContainer: { flexDirection: 'row', height: 170, alignItems: 'flex-end', justifyContent: 'space-around', paddingTop: spacing.xl },
        barWrapper: { alignItems: 'center', flex: 1, gap: spacing.xs },
        bar: { width: 20, backgroundColor: colors.primary, borderRadius: 4, minHeight: 4, opacity: 0.8 },
        progressTrack: { height: 12, backgroundColor: colors.secondary, borderRadius: 6, overflow: 'hidden' },
        progressFill: { height: '100%', backgroundColor: colors.success, borderRadius: 6 },
    });
