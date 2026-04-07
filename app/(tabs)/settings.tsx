import React, { useCallback, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Database, ListTree, LogOut, Moon, Plus, Sun, Trash2, Video } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { Button } from '../../src/components/Button';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { spacing } from '../../src/styles/theme';
import { addSampleContent, clearStoredContent, getStorageSummary, type StorageSummary } from '../../src/store/storage';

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

    const loadStorageSummary = useCallback(async () => {
        setStorageSummary(await getStorageSummary());
    }, []);

    useFocusEffect(useCallback(() => {
        loadStorageSummary();
    }, [loadStorageSummary]));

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

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.container}>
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

                <View style={{ flex: 1 }} />

                <Button
                    title="Log Out"
                    icon={<LogOut size={20} color={colors.danger} />}
                    variant="ghost"
                    onPress={handleLogout}
                    style={{ alignSelf: 'center', marginBottom: spacing.xl }}
                />
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        container: { padding: spacing.lg, gap: spacing.md, flex: 1 },
        settingCard: { padding: spacing.md, marginBottom: spacing.sm },
        settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
        settingIconText: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
        optionsRow: { flexDirection: 'column', gap: spacing.sm, marginTop: spacing.md },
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
    });
