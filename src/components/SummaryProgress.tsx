import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from './Button';
import { Card } from './Card';
import { Typography } from './Typography';
import { useAppTheme } from '../styles/ThemeProvider';
import { radius, spacing } from '../styles/theme';
import type { AiSummaryStatus } from '../types';

interface Props {
    status: AiSummaryStatus;
    onCancel?: () => void;
    onRetry?: () => void;
    errorMessage?: string;
}

const RUNNING_LABEL: Partial<Record<AiSummaryStatus, string>> = {
    registering: 'Registering session...',
    generating: 'Asking Claude...',
    persisting: 'Saving summary...',
    pending: 'Asking Claude...',
};

const RUNNING_PROGRESS: Partial<Record<AiSummaryStatus, number>> = {
    registering: 0.33,
    generating: 0.66,
    persisting: 1,
    pending: 0.66,
};

export function SummaryProgress({ status, onCancel, onRetry, errorMessage }: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const running = status in RUNNING_LABEL;

    if (running) {
        const progress = RUNNING_PROGRESS[status] ?? 0;
        return (
            <Card style={styles.card}>
                <View style={styles.row}>
                    <ActivityIndicator color={colors.primary} />
                    <Typography variant="body2" color={colors.textSecondary} style={styles.label}>
                        {RUNNING_LABEL[status]}
                    </Typography>
                    <Typography variant="caption" color={colors.textTertiary}>
                        {Math.round(progress * 100)}%
                    </Typography>
                </View>
                <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
                </View>
                {onCancel ? (
                    <View style={styles.actionRow}>
                        <Button title="Cancel" variant="ghost" onPress={onCancel} />
                    </View>
                ) : null}
            </Card>
        );
    }

    if (status === 'error') {
        return (
            <Card style={[styles.card, styles.errorCard]}>
                <Typography variant="body2" color={colors.danger}>
                    {errorMessage ?? 'Summary failed.'}
                </Typography>
                <Typography variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
                    The local placeholder summary is shown below.
                </Typography>
                {onRetry ? (
                    <View style={styles.actionRow}>
                        <Button title="Retry" variant="primary" onPress={onRetry} />
                    </View>
                ) : null}
            </Card>
        );
    }

    if (status === 'cancelled') {
        return (
            <Card style={styles.card}>
                <Typography variant="body2" color={colors.textSecondary}>
                    Stopped showing this run. Tokens already in use will still count.
                </Typography>
                {onRetry ? (
                    <View style={styles.actionRow}>
                        <Button title="Generate again" variant="primary" onPress={onRetry} />
                    </View>
                ) : null}
            </Card>
        );
    }

    return null;
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        card: {
            padding: spacing.md,
            borderColor: colors.border,
            borderWidth: 1,
            gap: spacing.sm,
        },
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
        },
        label: {
            flex: 1,
        },
        barTrack: {
            height: 6,
            borderRadius: radius.sm,
            backgroundColor: colors.secondary,
            overflow: 'hidden',
        },
        barFill: {
            height: '100%',
            backgroundColor: colors.primary,
        },
        errorCard: {
            borderColor: colors.danger,
        },
        actionRow: {
            alignItems: 'flex-end',
        },
    });
