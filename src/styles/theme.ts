export const colors = {
    background: '#F9FAFB', // Light neutral background
    card: '#FFFFFF',
    text: '#111827',
    textSecondary: '#6B7280',
    textTertiary: '#9CA3AF',
    primary: '#0F172A', // Deep slate for primary actions
    primaryText: '#FFFFFF',
    secondary: '#F3F4F6', // Light gray for secondary buttons
    secondaryText: '#374151',
    accent: '#3B82F6', // subtle blue for highlights if needed
    border: '#E5E7EB', // color for thingy
    danger: '#EF4444',
    success: '#10B981',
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
    sm: 8,
    md: 16,
    lg: 24, // Bento-style heavily rounded corners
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
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    md: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 4,
    },
};
