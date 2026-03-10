import React from 'react';
import { StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing } from '../styles/theme';

interface CardProps {
    children: React.ReactNode;
    style?: ViewStyle;
    onPress?: () => void;
    noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, style, onPress, noPadding }) => {
    const customStyles = [
        styles.card,
        noPadding ? { padding: 0 } : null,
        style,
    ];

    if (onPress) {
        return (
            <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={customStyles}>
                {children}
            </TouchableOpacity>
        );
    }

    return <View style={customStyles}>{children}</View>;
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        padding: spacing.lg,
        ...shadows.sm,
        borderWidth: 1,
        borderColor: colors.border,
    },
});
