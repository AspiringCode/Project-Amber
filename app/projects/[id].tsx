import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, Link as LinkIcon, PlayCircle, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import {
    MaterialReference,
    Project, Session,
    getMaterialsForProject,
    getProjectById, getSessionsForProject,
    saveMaterial
} from '../../src/store/storage';
import { colors, radius, spacing } from '../../src/styles/theme';

export default function ProjectDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();

    const [project, setProject] = useState<Project | null>(null);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [materials, setMaterials] = useState<MaterialReference[]>([]);

    const [isAddingMaterial, setIsAddingMaterial] = useState(false);
    const [newMaterialTitle, setNewMaterialTitle] = useState('');
    const [newMaterialContent, setNewMaterialContent] = useState('');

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
        loadData();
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
                <Typography variant="h2">Project Details</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <Card style={styles.infoCard}>
                    <Typography variant="h1">{project.name}</Typography>
                    {!!project.description && (
                        <Typography variant="body1" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                            {project.description}
                        </Typography>
                    )}
                    <Button
                        title="Start Documentation Session"
                        icon={<PlayCircle size={20} color={colors.primaryText} />}
                        onPress={() => router.push(`/session/capture?projectId=${project.id}`)}
                        style={{ marginTop: spacing.md }}
                    />
                </Card>

                {/* Sessions Section */}
                <Typography variant="h3" style={styles.sectionTitle}>Sessions</Typography>
                {sessions.length === 0 ? (
                    <Typography variant="body2" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
                        No sessions documented yet.
                    </Typography>
                ) : (
                    sessions.map(session => (
                        <Card key={session.id} style={styles.itemCard} onPress={() => router.push(`/session/${session.id}`)}>
                            <Typography variant="body1" weight="600">{session.title}</Typography>
                            <Typography variant="caption" color={colors.textSecondary}>
                                {new Date(session.createdAt).toLocaleString()}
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
                    materials.map(mat => (
                        <Card key={mat.id} style={styles.itemCard}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                                {mat.type === 'link' ? <LinkIcon size={16} color={colors.textSecondary} /> : <FileText size={16} color={colors.textSecondary} />}
                                <View style={{ flex: 1 }}>
                                    <Typography variant="body1" weight="600">{mat.title}</Typography>
                                    <Typography variant="body2" color={colors.textSecondary} numberOfLines={1}>{mat.content}</Typography>
                                </View>
                            </View>
                        </Card>
                    ))
                )}
            </ScrollView>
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
    infoCard: { marginBottom: spacing.md },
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
});
