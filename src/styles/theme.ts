import { Appearance } from 'react-native';

const lightColors = {
    background: '#F9FAFB', // Light neutral background
    card: '#FFFFFF',
    text: '#111827',
    textSecondary: '#6B7280',
    textTertiary: '#9CA3AF',
    primary: '#F59E0B', // Project Amber Orange
    primaryText: '#FFFFFF', // Text on primary button
    secondary: '#F3F4F6', // Light gray for secondary buttons / tags
    secondaryText: '#374151',
    accent: '#D97706', // Darker orange for pressed states / highlights
    border: '#E5E7EB',
    danger: '#EF4444',
    success: '#10B981',
};

const darkColors = {
    background: '#121212', // Deep dark ambient
    card: '#1E1E1E', // Slightly lighter for bento cards
    text: '#F9FAFB',
    textSecondary: '#9CA3AF',
    textTertiary: '#6B7280',
    primary: '#F59E0B', // Amber orange still pops
    primaryText: '#111827', // Dark text on amber button for contrast
    secondary: '#27272A', // Dark gray for secondary buttons
    secondaryText: '#D1D5DB',
    accent: '#FCD34D', // Lighter orange for accents in dark mode
    border: '#3F3F46', 
    danger: '#F87171',
    success: '#34D399',
};

// Expose a dynamic colors object based on current OS appearance by default.
// In actual screens, we'll use a Context/Hook to observe the synced AppSettings state.
const isSystemDark = Appearance.getColorScheme() === 'dark';
export const colors = isSystemDark ? darkColors : lightColors;

// We export the exact objects so the ThemeProvider can swap them
export const themes = {
    light: lightColors,
    dark: darkColors
};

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
    lg: 32, // Bento-style heavily rounded corners like the mockup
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
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 2,
    },
    md: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 6,
    },
};
