import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react-native';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';
import {
    deleteUserTemplate,
    getUserTemplates,
    saveUserTemplate,
    UserTemplate,
} from '../../src/store/storage';

const BUILT_IN_FORMATS = [
    { id: 'competition-log', name: 'Competition Log', description: 'For robotics/competition events', icon: '🏆' },
    { id: 'research-progress', name: 'Research Progress', description: 'Hypothesis and observations', icon: '🔬' },
    { id: 'engineering-journal', name: 'Engineering Journal', description: 'Design process and decisions', icon: '⚙️' },
    { id: 'field-report', name: 'Field Report', description: 'On-site observations and findings', icon: '📋' },
    { id: 'sprint-log', name: 'Sprint Log', description: 'Goals, progress, blockers', icon: '🚀' },
    { id: 'raw-export', name: 'Raw Export', description: 'All entries, unformatted', icon: '📄' },
];

export default function ExportFormatsScreen() {
    const { projectId, sessionIds, mode } = useLocalSearchParams<{
        projectId: string;
        sessionIds?: string;
        mode: string;
    }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newFields, setNewFields] = useState<string[]>(['']);

    const loadUserTemplates = useCallback(() => {
        getUserTemplates().then(setUserTemplates);
    }, []);
    useFocusEffect(loadUserTemplates);

    const navigateToPreview = (templateId: string) => {
        const sessionParam = sessionIds ? `&sessionIds=${sessionIds}` : '';
        router.push(
            `/export/preview?projectId=${projectId}&mode=${mode ?? 'project'}${sessionParam}&templateId=${templateId}` as any
        );
    };

    const resetCreateDraft = () => {
        setNewName('');
        setNewFields(['']);
    };

    const closeCreateModal = () => {
        resetCreateDraft();
        setShowCreateModal(false);
    };

    const handleCreateTemplate = async () => {
        const filledFields = newFields
            .map(field => field.trim())
            .filter(Boolean);

        if (!newName.trim() || filledFields.length === 0) {
            Alert.alert('Missing info', 'Please enter a template name and at least one field.');
            return;
        }

        const newTemplate: UserTemplate = {
            id: `ut-${Date.now()}`,
            name: newName.trim(),
            fields: filledFields.map((label, index) => ({
                id: `f-${index}`,
                label,
                type: 'multiline' as const,
            })),
            createdAt: Date.now(),
        };

        await saveUserTemplate(newTemplate);
        resetCreateDraft();
        setShowCreateModal(false);
        loadUserTemplates();
    };

    const handleDeleteUserTemplate = (id: string) => {
        Alert.alert('Delete Template', 'Remove this custom template?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    await deleteUserTemplate(id);
                    loadUserTemplates();
                },
            },
        ]);
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.iconButton} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <Typography variant="h3">Choose Format</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <Typography variant="h3" style={styles.sectionHeader}>Formats</Typography>
                <View style={styles.grid}>
                    {BUILT_IN_FORMATS.map(fmt => (
                        <TouchableOpacity
                            key={fmt.id}
                            style={[styles.formatCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                            activeOpacity={0.75}
                            onPress={() => navigateToPreview(fmt.id)}
                        >
                            <Typography style={styles.formatIcon}>{fmt.icon}</Typography>
                            <Typography variant="h3" style={styles.formatName} numberOfLines={2}>
                                {fmt.name}
                            </Typography>
                            <Typography variant="caption" color={colors.textSecondary} numberOfLines={2}>
                                {fmt.description}
                            </Typography>
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={styles.sectionRow}>
                    <Typography variant="h3" style={styles.sectionHeader}>Your Templates</Typography>
                    <TouchableOpacity
                        onPress={() => setShowCreateModal(true)}
                        style={styles.addTemplateBtn}
                        activeOpacity={0.7}
                    >
                        <Plus size={18} color={colors.primary} />
                        <Typography variant="caption" weight="600" color={colors.primary}>Create</Typography>
                    </TouchableOpacity>
                </View>

                {userTemplates.length === 0 ? (
                    <Card style={styles.emptyTemplates}>
                        <Typography variant="body2" color={colors.textSecondary}>
                            No custom templates yet. Tap Create to add one.
                        </Typography>
                    </Card>
                ) : (
                    <View style={styles.grid}>
                        {userTemplates.map(template => (
                            <View key={template.id} style={styles.templateCardWrap}>
                                <Card style={styles.templateCard} onPress={() => navigateToPreview(template.id)}>
                                    <Typography style={styles.formatIcon}>📝</Typography>
                                    <Typography variant="h3" style={styles.formatName} numberOfLines={2}>
                                        {template.name}
                                    </Typography>
                                    <Typography variant="caption" color={colors.textSecondary}>
                                        {template.fields.length} field{template.fields.length !== 1 ? 's' : ''}
                                    </Typography>
                                </Card>
                                <TouchableOpacity
                                    style={styles.deleteBtn}
                                    onPress={() => handleDeleteUserTemplate(template.id)}
                                    activeOpacity={0.7}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                >
                                    <Trash2 size={14} color={colors.danger} />
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                )}
            </ScrollView>

            <Modal visible={showCreateModal} animationType="slide" presentationStyle="pageSheet">
                <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
                    <View style={[styles.header, styles.modalHeader]}>
                        <TouchableOpacity onPress={closeCreateModal} style={styles.iconButton}>
                            <X size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Typography variant="h3" style={styles.modalTitle}>Create Template</Typography>
                        <Button
                            title="Save"
                            variant="primary"
                            onPress={handleCreateTemplate}
                            style={styles.saveButton}
                        />
                    </View>
                    <ScrollView contentContainerStyle={styles.container}>
                        <TextInput
                            style={styles.input}
                            placeholder="Template name"
                            value={newName}
                            onChangeText={setNewName}
                            placeholderTextColor={colors.textTertiary}
                            autoFocus
                        />
                        <Typography variant="h3" style={styles.fieldsHeader}>Fields</Typography>
                        {newFields.map((field, index) => (
                            <View key={index} style={styles.fieldRow}>
                                <TextInput
                                    style={[styles.input, styles.fieldInput]}
                                    placeholder={`Field ${index + 1} label`}
                                    value={field}
                                    onChangeText={text => {
                                        const updated = [...newFields];
                                        updated[index] = text;
                                        setNewFields(updated);
                                    }}
                                    placeholderTextColor={colors.textTertiary}
                                />
                                {newFields.length > 1 && (
                                    <TouchableOpacity
                                        onPress={() => setNewFields(newFields.filter((_, fieldIndex) => fieldIndex !== index))}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <X size={20} color={colors.danger} />
                                    </TouchableOpacity>
                                )}
                            </View>
                        ))}
                        <Button
                            title="Add Field"
                            variant="secondary"
                            icon={<Plus size={18} color={colors.secondaryText} />}
                            onPress={() => setNewFields([...newFields, ''])}
                            style={styles.addFieldButton}
                        />
                    </ScrollView>
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
        iconButton: { padding: 4 },
        container: { padding: spacing.md, paddingBottom: spacing.xxl },
        sectionHeader: { marginBottom: spacing.sm },
        sectionRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: spacing.sm,
        },
        addTemplateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
        grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
        templateCardWrap: {
            width: '47%',
            position: 'relative',
        },
        templateCard: {
            width: '100%',
        },
        formatCard: {
            width: '47%',
            borderRadius: radius.md,
            padding: spacing.md,
            borderWidth: 1,
            position: 'relative',
        },
        formatIcon: { fontSize: 28, marginBottom: spacing.sm },
        formatName: { marginBottom: 4 },
        deleteBtn: {
            position: 'absolute',
            top: spacing.sm,
            right: spacing.sm,
            padding: 2,
        },
        emptyTemplates: { marginBottom: spacing.lg },
        modalHeader: { borderBottomWidth: 1, borderBottomColor: colors.border },
        modalTitle: { flex: 1 },
        saveButton: { paddingVertical: 8, paddingHorizontal: 16 },
        fieldsHeader: { marginBottom: spacing.sm },
        input: {
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.sm,
            padding: spacing.md,
            marginBottom: spacing.md,
            color: colors.text,
            backgroundColor: colors.background,
        },
        fieldRow: {
            flexDirection: 'row',
            gap: spacing.sm,
            marginBottom: spacing.sm,
            alignItems: 'center',
        },
        fieldInput: {
            flex: 1,
            marginBottom: 0,
        },
        addFieldButton: { marginTop: spacing.sm },
    });
