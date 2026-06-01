import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { CheckCircle2, Database, KeyRound, ListTree, LogOut, Moon, Plus, ShieldCheck, Sparkles, Sun, Trash2, Video, XCircle } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { Button } from '../../src/components/Button';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';
import {
    addSampleContent,
    clearStoredContent,
    getBackendUrlOverride,
    getBackendToken,
    getStorageSummary,
    setBackendUrlOverride,
    setBackendToken,
    type StorageSummary,
} from '../../src/store/storage';
import { fetchBackendConfig, pingHealth } from '../../src/api/health';
import { getBackendUrl } from '../../src/api/config';

type ConnState = 'idle' | 'testing' | 'ok' | 'error';

export default function SettingsScreen() {
    const { colors, settings, updateSetting } = useAppTheme();
    const styles = createStyles(colors);
    const [storageSummary, setStorageSummary] = useState<StorageSummary>({
        projects: 0,
        sessions: 0,
        entries: 0,
        materials: 0,
    });
    const [isStorageBusy, setIsStorageBusy] = useState(false);

    // Backend config
    const [tokenInput, setTokenInput] = useState('');
    const [backendUrlInput, setBackendUrlInput] = useState(getBackendUrl());
    const [tokenSaving, setTokenSaving] = useState(false);
    const [connState, setConnState] = useState<ConnState>('idle');
    const [connError, setConnError] = useState<string | null>(null);
    const bundledBackendUrl = getBackendUrl();
    const effectiveBackendUrl = backendUrlInput.trim().replace(/\/+$/, '');
    const needsPrivacyUpdate = !!settings.aiConsentAcceptedAt && (settings.aiConsentVersion ?? 1) < 2;
    const requiresReconsent = settings.aiEnabled && needsPrivacyUpdate;

    const loadStorageSummary = useCallback(async () => {
        setStorageSummary(await getStorageSummary());
    }, []);

    useFocusEffect(useCallback(() => {
        loadStorageSummary();
    }, [loadStorageSummary]));

    useEffect(() => {
        (async () => {
            const [tok, urlOverride] = await Promise.all([
                getBackendToken(),
                getBackendUrlOverride(),
            ]);
            if (tok) setTokenInput(tok);
            if (urlOverride) setBackendUrlInput(urlOverride);
        })();
    }, []);

    useEffect(() => {
        if (!requiresReconsent) return;
        void updateSetting('aiEnabled', false);
    }, [requiresReconsent, updateSetting]);

    const handleLogout = () => {
        Alert.alert('Logout', 'You have been logged out (Mock).', [
            { text: 'OK', onPress: () => router.replace('/') }
        ]);
    };

    const handleAddSampleContent = async () => {
        setIsStorageBusy(true);
        try {
            await addSampleContent();
            await loadStorageSummary();
            Alert.alert('Storage Updated', 'Sample content was added.');
        } finally {
            setIsStorageBusy(false);
        }
    };

    const handleClearStorage = () => {
        Alert.alert(
            'Delete Stored Content',
            'This will delete all projects, sessions, entries, materials, and saved exports. Theme and video settings will be kept.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setIsStorageBusy(true);
                        try {
                            await clearStoredContent();
                            await loadStorageSummary();
                            Alert.alert('Storage Cleared', 'All stored content was deleted.');
                        } finally {
                            setIsStorageBusy(false);
                        }
                    },
                },
            ]
        );
    };

    const handleSaveToken = async () => {
        setTokenSaving(true);
        try {
            await Promise.all([
                setBackendToken(tokenInput),
                setBackendUrlOverride(backendUrlInput),
            ]);
            setConnState('idle');
            setConnError(null);
            Alert.alert('Saved', 'Backend URL and access token saved.');
        } finally {
            setTokenSaving(false);
        }
    };

    const handleTestConnection = async () => {
        setConnState('testing');
        setConnError(null);
        try {
            await Promise.all([
                setBackendToken(tokenInput),
                setBackendUrlOverride(backendUrlInput),
            ]);
            // 1) health (no auth)
            await pingHealth();
            // 2) config (auth required)
            await fetchBackendConfig();
            setConnState('ok');
        } catch (err) {
            setConnState('error');
            setConnError(err instanceof Error ? err.message : 'Unknown error');
        }
    };

    const handleAiToggle = async (next: boolean) => {
        if (next && (!settings.aiConsentAcceptedAt || (settings.aiConsentVersion ?? 1) < 2)) {
            // Force first-run consent. The privacy screen will set aiEnabled itself.
            router.push({ pathname: '/privacy', params: { intent: 'enable-ai' } } as never);
            return;
        }
        await updateSetting('aiEnabled', next);
    };

    const connColor = connState === 'ok' ? colors.success : connState === 'error' ? colors.danger : colors.textSecondary;
    const ConnIcon = connState === 'ok' ? CheckCircle2 : connState === 'error' ? XCircle : null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.container}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
            >
                <Typography variant="h2" style={{ marginBottom: spacing.sm }}>App Settings</Typography>

                <Card style={styles.settingCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingIconText}>
                            {settings.isDarkMode ? <Moon size={24} color={colors.textSecondary} /> : <Sun size={24} color={colors.textSecondary} />}
                            <View>
                                <Typography variant="h3">Dark Mode</Typography>
                                <Typography variant="caption" color={colors.textSecondary}>Applies immediately.</Typography>
                            </View>
                        </View>
                        <Switch
                            value={settings.isDarkMode}
                            onValueChange={(val) => updateSetting('isDarkMode', val)}
                            trackColor={{ false: colors.border, true: colors.primary }}
                        />
                    </View>
                </Card>

                <Card style={styles.settingCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingIconText}>
                            <Sparkles size={24} color={colors.primary} />
                            <View>
                                <Typography variant="h3">AI summaries</Typography>
                                <Typography variant="caption" color={colors.textSecondary}>
                                    {settings.aiEnabled ? 'On - Generate uses Claude, Deepgram, and vision.' : 'Off - placeholder summaries only.'}
                                </Typography>
                            </View>
                        </View>
                        <Switch
                            value={settings.aiEnabled && !requiresReconsent}
                            onValueChange={handleAiToggle}
                            trackColor={{ false: colors.border, true: colors.primary }}
                        />
                    </View>
                    {needsPrivacyUpdate ? (
                        <View style={styles.reconsentBanner}>
                            <Typography variant="body2" color={colors.text}>
                                Your privacy settings need an update. Tap to review.
                            </Typography>
                            <Button
                                title="Review"
                                icon={<ShieldCheck size={18} color={colors.primaryText} />}
                                variant="primary"
                                onPress={() => router.push({ pathname: '/privacy', params: { intent: 'enable-ai' } } as never)}
                                style={styles.reconsentButton}
                            />
                        </View>
                    ) : null}
                    <View style={styles.optionsRow}>
                        <Button
                            title={settings.aiConsentAcceptedAt ? 'Review privacy details' : 'Read what gets sent to Anthropic'}
                            icon={<ShieldCheck size={18} color={colors.secondaryText} />}
                            variant="secondary"
                            onPress={() => router.push('/privacy' as never)}
                        />
                    </View>
                </Card>

                <Card style={styles.settingCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingIconText}>
                            <KeyRound size={24} color={colors.textSecondary} />
                            <View>
                                <Typography variant="h3">Backend access token</Typography>
                                <Typography variant="caption" color={colors.textSecondary}>
                                    {effectiveBackendUrl ? effectiveBackendUrl : 'No backend URL configured.'}
                                </Typography>
                            </View>
                        </View>
                    </View>
                    <TextInput
                        value={backendUrlInput}
                        onChangeText={setBackendUrlInput}
                        placeholder={bundledBackendUrl || 'https://amber-backend.your-subdomain.workers.dev'}
                        placeholderTextColor={colors.textTertiary}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        style={styles.tokenInput}
                    />
                    <TextInput
                        value={tokenInput}
                        onChangeText={setTokenInput}
                        placeholder="Paste token (tok_...)"
                        placeholderTextColor={colors.textTertiary}
                        autoCapitalize="none"
                        autoCorrect={false}
                        secureTextEntry
                        style={styles.tokenInput}
                    />
                    <View style={styles.optionsRow}>
                        <Button
                            title="Save access"
                            variant="primary"
                            loading={tokenSaving}
                            onPress={handleSaveToken}
                            disabled={tokenSaving}
                        />
                        <Button
                            title={connState === 'testing' ? 'Testing...' : 'Test connection'}
                            variant="secondary"
                            loading={connState === 'testing'}
                            onPress={handleTestConnection}
                            disabled={!effectiveBackendUrl}
                        />
                    </View>
                    {connState !== 'idle' ? (
                        <View style={styles.connStatusRow}>
                            {ConnIcon ? <ConnIcon size={16} color={connColor} /> : null}
                            <Typography variant="caption" color={connColor}>
                                {connState === 'ok' ? 'Connected - token and config look good.'
                                    : connState === 'error' ? `Could not connect: ${connError ?? 'unknown'}`
                                    : 'Testing...'}
                            </Typography>
                        </View>
                    ) : null}
                </Card>

                <Card style={styles.settingCard}>
                    <View style={styles.settingRow}>
                         <View style={styles.settingIconText}>
                             <Video size={24} color={colors.textSecondary} />
                             <View>
                                 <Typography variant="h3">Video Capture Behavior</Typography>
                                 <Typography variant="caption" color={colors.textSecondary}>How should videos be handled?</Typography>
                             </View>
                         </View>
                    </View>

                    <View style={styles.optionsRow}>
                        <Button
                            title="Always Save"
                            variant={settings.videoPreference === 'SAVE_ALL' ? 'primary' : 'secondary'}
                            style={styles.optionBtn}
                            onPress={() => updateSetting('videoPreference', 'SAVE_ALL')}
                        />
                        <Button
                            title="Just Frames"
                            variant={settings.videoPreference === 'EXTRACT_FRAMES' ? 'primary' : 'secondary'}
                            style={styles.optionBtn}
                            onPress={() => updateSetting('videoPreference', 'EXTRACT_FRAMES')}
                        />
                         <Button
                            title="Ask Me"
                            variant={settings.videoPreference === 'ASK_EVERY_TIME' ? 'primary' : 'secondary'}
                            style={styles.optionBtn}
                            onPress={() => updateSetting('videoPreference', 'ASK_EVERY_TIME')}
                        />
                    </View>
                </Card>

                <Card style={styles.settingCard}>
                    <View style={styles.settingRow}>
                        <View style={styles.settingIconText}>
                            <Database size={24} color={colors.textSecondary} />
                            <View>
                                <Typography variant="h3">Storage</Typography>
                                <Typography variant="caption" color={colors.textSecondary}>Add or delete stored app content.</Typography>
                            </View>
                        </View>
                    </View>

                    <View style={styles.storageStatsRow}>
                        <View style={styles.storageStat}>
                            <Typography variant="h3">{storageSummary.projects}</Typography>
                            <Typography variant="caption" color={colors.textSecondary}>Projects</Typography>
                        </View>
                        <View style={styles.storageStat}>
                            <Typography variant="h3">{storageSummary.sessions}</Typography>
                            <Typography variant="caption" color={colors.textSecondary}>Sessions</Typography>
                        </View>
                        <View style={styles.storageStat}>
                            <Typography variant="h3">{storageSummary.entries}</Typography>
                            <Typography variant="caption" color={colors.textSecondary}>Entries</Typography>
                        </View>
                        <View style={styles.storageStat}>
                            <Typography variant="h3">{storageSummary.materials}</Typography>
                            <Typography variant="caption" color={colors.textSecondary}>Materials</Typography>
                        </View>
                    </View>

                    <View style={styles.optionsRow}>
                        <Button
                            title="Manage by Project or Session"
                            icon={<ListTree size={18} color={colors.secondaryText} />}
                            variant="secondary"
                            onPress={() => router.push('/storage' as never)}
                            disabled={isStorageBusy}
                        />
                        <Button
                            title="Add Sample Content"
                            icon={<Plus size={18} color={colors.primaryText} />}
                            variant="primary"
                            onPress={handleAddSampleContent}
                            loading={isStorageBusy}
                            disabled={isStorageBusy}
                        />
                        <Button
                            title="Delete All Content"
                            icon={<Trash2 size={18} color="#FFFFFF" />}
                            variant="danger"
                            onPress={handleClearStorage}
                            loading={isStorageBusy}
                            disabled={isStorageBusy}
                        />
                    </View>
                </Card>

                <Button
                    title="Log Out"
                    icon={<LogOut size={20} color={colors.danger} />}
                    variant="ghost"
                    onPress={handleLogout}
                    style={{ alignSelf: 'center', marginBottom: spacing.xl }}
                />
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        scroll: { flex: 1 },
        container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
        settingCard: { padding: spacing.md, marginBottom: spacing.sm },
        settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
        settingIconText: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
        optionsRow: { flexDirection: 'column', gap: spacing.sm, marginTop: spacing.md },
        reconsentBanner: {
            marginTop: spacing.md,
            padding: spacing.md,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.primary,
            backgroundColor: colors.tagBg,
            gap: spacing.sm,
        },
        reconsentButton: { alignSelf: 'flex-start' },
        optionBtn: { paddingVertical: spacing.xs },
        storageStatsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
        storageStat: {
            flexGrow: 1,
            minWidth: '22%',
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.sm,
            borderRadius: 12,
            backgroundColor: colors.secondary,
            alignItems: 'center',
        },
        tokenInput: {
            marginTop: spacing.md,
            borderWidth: 1, borderColor: colors.border, borderRadius: 10,
            paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
            color: colors.text, backgroundColor: colors.card,
        },
        connStatusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
    });
