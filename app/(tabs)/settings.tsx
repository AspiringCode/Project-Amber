import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LogOut, Moon, Sun, Video } from 'lucide-react-native';

import { Card } from '../../src/components/Card';
import { Typography } from '../../src/components/Typography';
import { Button } from '../../src/components/Button';
import { colors, spacing } from '../../src/styles/theme';
import { AppSettings, getSettings, saveSettings, VideoPreference } from '../../src/store/storage';

export default function SettingsScreen() {
    const [settings, setSettings] = useState<AppSettings | null>(null);

    useEffect(() => {
        (async () => {
            const s = await getSettings();
            setSettings(s);
        })();
    }, []);

    const updateSetting = async (key: keyof AppSettings, value: any) => {
        if (!settings) return;
        const newSettings = { ...settings, [key]: value };
        setSettings(newSettings);
        await saveSettings(newSettings);
    };

    const handleLogout = () => {
        Alert.alert('Logout', 'You have been logged out (Mock).', [
            { text: 'OK', onPress: () => router.replace('/(tabs)/index') }
        ]);
    };

    if (!settings) return null;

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
                                <Typography variant="caption" color={colors.textSecondary}>App requires restart to apply.</Typography>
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

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    container: { padding: spacing.lg, gap: spacing.md, flex: 1 },
    settingCard: { padding: spacing.md, marginBottom: spacing.sm },
    settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    settingIconText: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    optionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    optionBtn: { flex: 1, paddingVertical: spacing.xs }
});
