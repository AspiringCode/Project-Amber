import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ArrowLeft, CheckSquare, Square } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';
import { getSessionsForProject, Session } from '../../src/store/storage';

export default function ExportSessionSelectScreen() {
    const { projectId } = useLocalSearchParams<{ projectId: string }>();
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [selected, setSelected] = useState<Set<string>>(new Set());

    useFocusEffect(useCallback(() => {
        if (projectId) getSessionsForProject(projectId).then(setSessions);
    }, [projectId]));

    const toggle = (id: string) => {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    const handleContinue = () => {
        if (selected.size === 0) return;
        const ids = Array.from(selected).join(',');
        router.push(`/export/formats?projectId=${projectId}&sessionIds=${ids}&mode=sessions` as any);
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={{ padding: 4 }} activeOpacity={0.7}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <Typography variant="h3" style={{ flex: 1 }}>Select Sessions</Typography>
                <Typography variant="caption" color={colors.textSecondary}>
                    {selected.size} selected
                </Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                {sessions.length === 0 ? (
                    <Typography
                        variant="body1"
                        color={colors.textSecondary}
                        style={{ textAlign: 'center', marginTop: spacing.xl }}
                    >
                        No sessions in this project yet.
                    </Typography>
                ) : (
                    sessions.map(session => {
                        const isSelected = selected.has(session.id);
                        return (
                            <TouchableOpacity
                                key={session.id}
                                activeOpacity={0.75}
                                onPress={() => toggle(session.id)}
                            >
                                <Card style={[
                                    styles.sessionCard,
                                    isSelected && { borderColor: colors.primary, borderWidth: 2 },
                                ]}>
                                    <View style={styles.sessionRow}>
                                        <View style={{ flex: 1 }}>
                                            <Typography variant="h3">{session.title}</Typography>
                                            <Typography
                                                variant="caption"
                                                color={colors.textSecondary}
                                                style={{ marginTop: 4 }}
                                            >
                                                {new Date(session.createdAt).toLocaleDateString('en-US', {
                                                    weekday: 'short', month: 'short', day: 'numeric',
                                                })}
                                            </Typography>
                                        </View>
                                        <View style={styles.checkboxSlot}>
                                            {isSelected
                                                ? <CheckSquare size={24} color={colors.primary} />
                                                : <Square size={24} color={colors.textTertiary} />
                                            }
                                        </View>
                                    </View>
                                </Card>
                            </TouchableOpacity>
                        );
                    })
                )}
            </ScrollView>

            <View style={styles.footer}>
                <Button
                    title={`Continue${selected.size > 0 ? ` (${selected.size} session${selected.size !== 1 ? 's' : ''})` : ''}`}
                    variant="primary"
                    onPress={handleContinue}
                    disabled={selected.size === 0}
                    style={{ borderRadius: 9999, width: '100%' }}
                />
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            padding: spacing.md,
            gap: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        container: { padding: spacing.md, gap: spacing.sm, paddingBottom: 100 },
        sessionCard: { marginBottom: 0 },
        sessionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
        checkboxSlot: { width: 28, alignItems: 'center' },
        footer: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: spacing.md,
            backgroundColor: colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
    });
