import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Sparkles } from 'lucide-react-native';

import { Button } from '../../src/components/Button';
import { Typography } from '../../src/components/Typography';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { radius, spacing } from '../../src/styles/theme';

export default function ExportComingSoonScreen() {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.container}>
                <View style={styles.iconCircle}>
                    <Sparkles size={36} color={colors.primary} />
                </View>
                <Typography variant="h2" align="center" style={styles.heading}>
                    Service Coming Soon
                </Typography>
                <Typography variant="body1" color={colors.textSecondary} align="center" style={styles.body}>
                    Cloud export is under development. Check back in a future update.
                </Typography>
            </View>

            <View style={styles.footer}>
                <Button
                    title="Back to Export"
                    variant="primary"
                    onPress={() => router.push('/(tabs)/export' as any)}
                    style={styles.button}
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
        container: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.xl,
        },
        iconCircle: {
            width: 96,
            height: 96,
            borderRadius: radius.full,
            backgroundColor: colors.tagBg,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing.lg,
        },
        heading: {
            marginBottom: spacing.sm,
        },
        body: {
            maxWidth: 320,
        },
        footer: {
            padding: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
        },
        button: {
            width: '100%',
            borderRadius: 9999,
        },
    });
