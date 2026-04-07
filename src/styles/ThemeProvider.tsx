import React, { createContext, useContext, useEffect, useState } from 'react';

import { defaultSettings, getSettings, saveSettings, type AppSettings } from '../store/storage';
import { themes, type ThemeColors } from './theme';

type ThemeContextValue = {
    colors: ThemeColors;
    settings: AppSettings;
    updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<AppSettings>(defaultSettings);

    useEffect(() => {
        let isMounted = true;

        const loadSettings = async () => {
            const storedSettings = await getSettings();
            if (isMounted) {
                setSettings(storedSettings);
            }
        };

        loadSettings();

        return () => {
            isMounted = false;
        };
    }, []);

    const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
        const nextSettings = { ...settings, [key]: value };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
    };

    const colors = settings.isDarkMode ? themes.dark : themes.light;

    return (
        <ThemeContext.Provider value={{ colors, settings, updateSetting }}>
            {children}
        </ThemeContext.Provider>
    );
};

export function useAppTheme(): ThemeContextValue {
    const context = useContext(ThemeContext);

    if (!context) {
        throw new Error('useAppTheme must be used within ThemeProvider');
    }

    return context;
}
