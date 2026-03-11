import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing } from '../styles/theme';

interface CardProps {
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    onPress?: () => void;
    onLongPress?: () => void;
    noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, style, onPress, onLongPress, noPadding }) => {
    const customStyles = [
        styles.card,
        noPadding ? { padding: 0 } : null,
        style,
    ];

    if (onPress || onLongPress) {
        return (
            <TouchableOpacity activeOpacity={0.8} onPress={onPress} onLongPress={onLongPress} style={customStyles}>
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
