import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TextStyle, TouchableOpacity, ViewStyle } from 'react-native';

import { useAppTheme } from '../styles/ThemeProvider';
import { radius, spacing, typography } from '../styles/theme';

interface ButtonProps {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    style?: ViewStyle;
    textStyle?: TextStyle;
    icon?: React.ReactNode;
    loading?: boolean;
    disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
    title,
    onPress,
    variant = 'primary',
    style,
    textStyle,
    icon,
    loading,
    disabled,
}) => {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    const getContainerStyle = (): ViewStyle => {
        switch (variant) {
            case 'secondary':
                return { backgroundColor: colors.secondary };
            case 'danger':
                return { backgroundColor: colors.danger };
            case 'ghost':
                return { backgroundColor: 'transparent', borderWidth: 0 };
            case 'primary':
            default:
                return { backgroundColor: colors.primary };
        }
    };

    const getTextStyle = (): TextStyle => {
        switch (variant) {
            case 'secondary':
            case 'ghost':
                return { color: colors.secondaryText };
            case 'danger':
            case 'primary':
            default:
                return { color: colors.primaryText };
        }
    };

    return (
        <TouchableOpacity
            activeOpacity={0.8}
            onPress={onPress}
            disabled={disabled || loading}
            style={[
                styles.container,
                getContainerStyle(),
                (disabled || loading) && { opacity: 0.6 },
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={getTextStyle().color} />
            ) : (
                <>
                    {icon && <React.Fragment>{icon}</React.Fragment>}
                    <Text style={[styles.text, getTextStyle(), textStyle]}>{title}</Text>
                </>
            )}
        </TouchableOpacity>
    );
};

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        container: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.md,
            gap: spacing.sm,
        },
        text: {
            ...typography.body1,
            fontWeight: '600',
            color: colors.text,
        },
    });
