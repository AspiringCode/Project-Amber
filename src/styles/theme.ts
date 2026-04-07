import { Appearance } from 'react-native';

const lightColors = {
    background: '#FAFAF7',   // warm cream white
    card: '#FFFFFF',
    text: '#111827',
    textSecondary: '#6B7280',
    textTertiary: '#9CA3AF',
    primary: '#F59E0B',
    primaryText: '#FFFFFF',
    secondary: '#F3F4F6',
    secondaryText: '#374151',
    accent: '#D97706',
    border: '#E5E7EB',
    danger: '#EF4444',
    success: '#10B981',
    tagBg: '#FEF3C7',
    tagText: '#92400E',
    heroBg: '#FFF7E6',
    noteCardBg: '#FFFBEB',
};

const darkColors = {
    background: '#121212',
    card: '#1E1E1E',
    text: '#F9FAFB',
    textSecondary: '#9CA3AF',
    textTertiary: '#6B7280',
    primary: '#F59E0B',
    primaryText: '#111827',
    secondary: '#27272A',
    secondaryText: '#D1D5DB',
    accent: '#FCD34D',
    border: '#3F3F46',
    danger: '#F87171',
    success: '#34D399',
    tagBg: '#3D2E05',
    tagText: '#FCD34D',
    heroBg: '#2A2000',
    noteCardBg: '#27230A',
};

export type ThemeColors = typeof lightColors;

// Legacy static export retained for compatibility with any untouched files.
export const colors = lightColors;

// We export the exact objects so the ThemeProvider can swap them
export const themes = { light: lightColors, dark: darkColors };

export const spacing = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
};

export const radius = {
    sm: 12,
    md: 20,
    lg: 32,
    full: 9999,
};

export const typography = {
    h1: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.5 },
    h2: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.5 },
    h3: { fontSize: 18, fontWeight: '600' as const, letterSpacing: -0.25 },
    body1: { fontSize: 16, fontWeight: '400' as const },
    body2: { fontSize: 14, fontWeight: '400' as const },
    caption: { fontSize: 12, fontWeight: '500' as const },
};

export const shadows = {
    sm: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
        elevation: 2,
    },
    md: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.10,
        shadowRadius: 12,
        elevation: 6,
    },
};
