import React from 'react';
import { Text, TextProps } from 'react-native';
import { colors, typography } from '../styles/theme';

interface TypographyProps extends TextProps {
    variant?: 'h1' | 'h2' | 'h3' | 'body1' | 'body2' | 'caption';
    color?: string;
    weight?: '400' | '500' | '600' | '700';
    align?: 'auto' | 'left' | 'right' | 'center' | 'justify';
}

export const Typography: React.FC<TypographyProps> = ({
    children,
    variant = 'body1',
    color = colors.text,
    weight,
    align,
    style,
    ...props
}) => {
    return (
        <Text
            style={[
                typography[variant],
                { color },
                weight && { fontWeight: weight },
                align && { textAlign: align },
                style,
            ]}
            {...props}
        >
            {children}
        </Text>
    );
};
