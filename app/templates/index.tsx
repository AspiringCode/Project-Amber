import { router } from 'expo-router';
import { ArrowLeft, BookTemplate } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { defaultTemplates } from '../../src/store/storage';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';

export default function TemplatesScreen() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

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
                <Typography variant="h2">Templates</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.infoBox}>
                    <Typography variant="body2" color={colors.textSecondary}>
                        These are pre-built document templates. When generating a summary for a session or project,
                        you can export it matching one of these structures. (Custom templates coming soon).
                    </Typography>
                </View>

                {defaultTemplates.map(template => (
                    <Card key={template.id} style={styles.templateCard}>
                        <View style={styles.templateHeader}>
                            <BookTemplate size={20} color={colors.primary} />
                            <Typography variant="h3">{template.name}</Typography>
                        </View>
                        <View style={styles.fieldsList}>
                            {template.fields.map(field => (
                                <View key={field.id} style={styles.fieldItem}>
                                    <View style={styles.bullet} />
                                    <Typography variant="body2" color={colors.textSecondary}>
                                        {field.label} ({field.type})
                                    </Typography>
                                </View>
                            ))}
                        </View>
                    </Card>
                ))}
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
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
        },
        container: {
            padding: spacing.md,
            gap: spacing.md,
        },
        infoBox: {
            padding: spacing.md,
            backgroundColor: colors.secondary,
            borderRadius: spacing.sm,
            marginBottom: spacing.sm,
        },
        templateCard: {
            marginBottom: spacing.xs,
        },
        templateHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginBottom: spacing.md,
        },
        fieldsList: {
            gap: spacing.xs,
        },
        fieldItem: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
        },
        bullet: {
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.border,
        },
    });
