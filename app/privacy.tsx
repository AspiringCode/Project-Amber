import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { Typography } from '../src/components/Typography';
import { useAppTheme } from '../src/styles/ThemeProvider';
import { spacing } from '../src/styles/theme';

export default function PrivacyConsentScreen() {
    const { intent } = useLocalSearchParams<{ intent?: string }>();
    const { colors, settings, updateSetting } = useAppTheme();
    const styles = createStyles(colors);
    const [accepting, setAccepting] = useState(false);

    const isEnableFlow = intent === 'enable-ai';

    const handleAccept = async () => {
        setAccepting(true);
        try {
            await updateSetting('aiConsentAcceptedAt', Date.now());
            await updateSetting('aiConsentVersion', 2);
            if (isEnableFlow) await updateSetting('aiEnabled', true);
            router.back();
        } catch (err) {
            Alert.alert('Could not save consent', err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setAccepting(false);
        }
    };

    const handleDecline = () => {
        if (isEnableFlow) void updateSetting('aiEnabled', false);
        router.back();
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
                <Typography variant="h3">AI features and your data</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <Card style={styles.heroCard}>
                    <View style={styles.heroIcon}>
                        <ShieldCheck size={28} color={colors.primary} />
                    </View>
                    <Typography variant="h2" style={{ marginBottom: spacing.sm }}>
                        Before AI summaries turn on
                    </Typography>
                    <Typography variant="body1" color={colors.textSecondary}>
                        Project Amber can generate structured documentation from your session entries by sending data to Anthropic&apos;s Claude API and Deepgram through a small backend you control.
                    </Typography>
                </Card>

                <Card style={styles.card}>
                    <Typography variant="h3" style={{ marginBottom: spacing.sm }}>What gets sent</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Typed notes you record in a session.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Audio you record while AI is enabled may be sent to Deepgram for transcription.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Images extracted from your videos may be sent to Anthropic for captioning when you tap Generate Summary.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Session goals, timestamps, and selected template fields.</Typography>
                </Card>

                <Card style={styles.card}>
                    <Typography variant="h3" style={{ marginBottom: spacing.sm }}>Retention</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Deepgram and our backend do not retain audio beyond the request duration.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Anthropic and our backend do not retain extracted video images beyond the request duration.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Transcribed text and generated summaries are stored locally in the app.</Typography>
                </Card>

                <Card style={styles.card}>
                    <Typography variant="h3" style={{ marginBottom: spacing.sm }}>You stay in control</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Toggle Enable AI summaries off in Settings at any time.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- With AI off, the existing placeholder summary still works.</Typography>
                    <Typography variant="body2" color={colors.textSecondary} style={styles.bullet}>- Anthropic does not retain standard API inputs for training.</Typography>
                </Card>

                {settings.aiConsentAcceptedAt && !isEnableFlow ? (
                    <Typography variant="caption" color={colors.textTertiary} style={{ marginTop: spacing.sm }}>
                        {`You first accepted on ${new Date(settings.aiConsentAcceptedAt).toLocaleDateString()}.`}
                    </Typography>
                ) : null}
            </ScrollView>

            <View style={styles.actionBar}>
                {isEnableFlow ? (
                    <>
                        <Button
                            title="I accept - turn AI on"
                            variant="primary"
                            loading={accepting}
                            onPress={handleAccept}
                            style={styles.actionBtn}
                        />
                        <Button title="Cancel" variant="ghost" onPress={handleDecline} style={styles.actionBtn} />
                    </>
                ) : (
                    <Button title="Got it" variant="primary" onPress={() => router.back()} style={styles.actionBtn} />
                )}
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
        container: { padding: spacing.md, gap: spacing.md, paddingBottom: 140 },
        heroCard: { padding: spacing.lg, gap: spacing.sm, borderColor: colors.primary, borderWidth: 1, backgroundColor: colors.heroBg },
        heroIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tagBg, marginBottom: spacing.sm },
        card: { padding: spacing.md, gap: spacing.xs },
        bullet: { marginBottom: 4 },
        actionBar: {
            position: 'absolute', left: 0, right: 0, bottom: 0,
            padding: spacing.md, gap: spacing.sm,
            backgroundColor: colors.background,
            borderTopWidth: 1, borderTopColor: colors.border,
        },
        actionBtn: { width: '100%' },
    });
