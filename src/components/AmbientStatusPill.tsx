import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '../styles/ThemeProvider';
import { radius, spacing } from '../styles/theme';
import type { AmbientStatus } from '../types';
import { Button } from './Button';
import { Card } from './Card';
import { Typography } from './Typography';

interface Props {
    status: AmbientStatus;
    elapsedMs: number;
    onStart: () => void;
    onStop: () => void;
    onResume: () => void;
}

function formatMmSs(ms: number): string {
    const total = Math.floor(ms / 1000);
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
}

export function AmbientStatusPill({ status, elapsedMs, onStart, onStop, onResume }: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);

    if (status === 'idle') {
        return (
            <Card style={styles.card}>
                <Button
                    title="Start ambient recording"
                    variant="secondary"
                    onPress={onStart}
                    style={styles.btn}
                />
            </Card>
        );
    }

    if (status === 'stopped') {
        return (
            <Card style={styles.card}>
                <Typography variant="caption" color={colors.textSecondary}>
                    {`Ambient stopped - ${formatMmSs(elapsedMs)} captured`}
                </Typography>
            </Card>
        );
    }

    if (status === 'recording') {
        return (
            <Card style={[styles.card, styles.recordingCard]}>
                <View style={styles.row}>
                    <View style={styles.dot} />
                    <Typography variant="body2" color={colors.text} style={styles.label}>
                        {`Ambient: ${formatMmSs(elapsedMs)}`}
                    </Typography>
                    <Button title="Stop" variant="ghost" onPress={onStop} />
                </View>
            </Card>
        );
    }

    return (
        <Card style={[styles.card, styles.interruptedCard]}>
            <Typography variant="body2" color={colors.textSecondary}>
                Ambient paused (call or backgrounded?)
            </Typography>
            <View style={styles.actionRow}>
                <Button title="Resume" variant="primary" onPress={onResume} />
                <Button title="Stop completely" variant="ghost" onPress={onStop} />
            </View>
        </Card>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        card: { padding: spacing.sm, borderColor: colors.border, borderWidth: 1, marginBottom: spacing.sm },
        recordingCard: { borderColor: colors.danger },
        interruptedCard: { borderColor: colors.primary, gap: spacing.sm },
        row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
        dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
        label: { flex: 1 },
        actionRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
        btn: { borderRadius: radius.full, alignSelf: 'stretch' },
    });
