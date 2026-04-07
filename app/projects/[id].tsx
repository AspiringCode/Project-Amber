import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CheckCircle2, Circle, FileText, Link as LinkIcon, PlayCircle, Plus } from 'lucide-react-native';
import React, { useCallback, useState, useEffect } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TabView, TabBar } from 'react-native-tab-view';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import {
    MaterialReference,
    Project, Session, Todo,
    getMaterialsForProject,
    getProjectById, getSessionsForProject,
    saveMaterial, updateProjectTodos,
    saveSession, deleteSession, getSessionSizeMb
} from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

function MaterialsRoute({ project, sessions, materials, reload }: any) {
    const [isAddingMaterial, setIsAddingMaterial] = useState(false);
    const [newMaterialTitle, setNewMaterialTitle] = useState('');
    const [newMaterialContent, setNewMaterialContent] = useState('');
    const [sessionSizes, setSessionSizes] = useState<Record<string, number>>({});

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

    return (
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

            {/* Filter Chips Placeholder */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginBottom: spacing.md }}>
                <View style={{ backgroundColor: colors.secondary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full }}>
                    <Typography variant="caption" weight="600" color={colors.primary}>Tags</Typography>
                </View>
                <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full }}>
                    <Typography variant="caption" weight="600" color={colors.textSecondary}>Pages</Typography>
                </View>
                <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full }}>
                    <Typography variant="caption" weight="600" color={colors.textSecondary}>Notes</Typography>
                </View>
            </ScrollView>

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
                                    color={mat.type === 'link' ? colors.primaryText : colors.textSecondary}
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
    );
}

function PlannerRoute({ project, reload }: any) {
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

function VisualizationsRoute({ sessions, project }: any) {
    // Generate a mocked Time vs Sessions bar chart
    // For MVP, we'll just plot the last 7 sessions by "duration" or entry count.
    // We mock "time" with standard heights.
    
    // Reverse sessions so oldest is first (left to right)
    const chartData = [...sessions].reverse().slice(-10);

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Card style={styles.chartCard}>
                <Typography variant="h3">Timeline Activity</Typography>
                <Typography variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.xl }}>
                    Input events across recent sessions
                </Typography>

                <View style={styles.chartContainer}>
                    {chartData.length === 0 ? (
                        <View style={{ height: 150, justifyContent: 'center', alignItems: 'center' }}>
                            <Typography variant="body2" color={colors.textSecondary}>Not enough data to graph.</Typography>
                        </View>
                    ) : (
                        chartData.map((session: Session, index: number) => {
                            // Mock height based on title length or random for visualization
                            const mockHeight = 40 + (session.title.length * 5) % 100;
                            return (
                                <View key={session.id} style={styles.barWrapper}>
                                    <View style={[styles.bar, { height: mockHeight }]} />
                                    <Typography variant="caption" color={colors.textSecondary} style={{ marginTop: 4, fontSize: 10 }}>
                                        S{index + 1}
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
                    To-Do's vs Finished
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
    const { id, selectMode } = useLocalSearchParams<{ id: string, selectMode?: string }>();
    const layout = useWindowDimensions();

    const [project, setProject] = useState<Project | null>(null);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [materials, setMaterials] = useState<MaterialReference[]>([]);

    const [index, setIndex] = useState(0);
    const [routes] = useState([
        { key: 'materials', title: 'Materials' },
        { key: 'planner', title: 'Compass' },
        { key: 'visualizations', title: 'Insights' },
    ]);

    // Handle initial auto-navigation if we arrived via "Start Documenting" selectMode
    useEffect(() => {
        if (selectMode === 'true' && project) {
            // Unset the selectMode parameter via replace without animation, then push
            router.setParams({ selectMode: '' });
            router.push(`/session/capture?projectId=${project.id}`);
        }
    }, [selectMode, project]);

    const loadData = async () => {
        if (!id) return;
        const p = await getProjectById(id);
        if (p) {
            setProject(p);
            const s = await getSessionsForProject(p.id);
            setSessions(s);
            const m = await getMaterialsForProject(p.id);
            setMaterials(m);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [id])
    );

    const renderScene = ({ route }: any) => {
        switch (route.key) {
            case 'materials':
                return <MaterialsRoute project={project} sessions={sessions} materials={materials} reload={loadData} />;
            case 'planner':
                return <PlannerRoute project={project} reload={loadData} />;
            case 'visualizations':
                return <VisualizationsRoute project={project} sessions={sessions} />;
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
                            activeColor={colors.primaryText}
                            inactiveColor={colors.textSecondary}
                        />
                    )}
                />
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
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
    formActions: { flexDirection: 'row', gap: spacing.md },
    
    // Planner specific
    addTodoRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
    todoItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
    
    // Chart specific
    chartCard: { padding: spacing.lg, paddingBottom: spacing.xl },
    chartContainer: { flexDirection: 'row', height: 150, alignItems: 'flex-end', justifyContent: 'space-around', paddingTop: spacing.xl },
    barWrapper: { alignItems: 'center', flex: 1 },
    bar: { width: 20, backgroundColor: colors.primary, borderRadius: 4, minHeight: 4, opacity: 0.8 },
    progressTrack: { height: 12, backgroundColor: colors.secondary, borderRadius: 6, overflow: 'hidden' },
    progressFill: { height: '100%', backgroundColor: colors.success, borderRadius: 6 },
});
