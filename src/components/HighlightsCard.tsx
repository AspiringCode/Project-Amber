import { Sparkles } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from './Card';
import { Typography } from './Typography';
import { useAppTheme } from '../styles/ThemeProvider';
import { spacing } from '../styles/theme';

interface Props {
    highlights: { title: string; lines: string[] }[];
}

export function HighlightsCard({ highlights }: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    if (!highlights || highlights.length === 0) return null;

    return (
        <Card style={styles.card}>
            <View style={styles.headerRow}>
                <Sparkles size={18} color={colors.primary} />
                <Typography variant="h3" color={colors.text}>Highlights</Typography>
            </View>
            {highlights.map((highlight, idx) => (
                <View key={`${highlight.title}-${idx}`} style={styles.item}>
                    <Typography variant="body1" weight="600" color={colors.text} style={styles.itemTitle}>
                        {highlight.title}
                    </Typography>
                    {highlight.lines.map((line, lineIdx) => (
                        <Typography
                            key={`${highlight.title}-${lineIdx}`}
                            variant="body2"
                            color={colors.textSecondary}
                            style={styles.line}
                        >
                            {`- ${line}`}
                        </Typography>
                    ))}
                </View>
            ))}
        </Card>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        card: {
            backgroundColor: colors.heroBg,
            borderColor: colors.primary,
            borderWidth: 1,
            padding: spacing.md,
            marginBottom: spacing.md,
        },
        headerRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            marginBottom: spacing.sm,
        },
        item: {
            marginBottom: spacing.sm,
        },
        itemTitle: {
            marginBottom: 4,
        },
        line: {
            marginBottom: 2,
        },
    });
