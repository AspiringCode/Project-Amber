import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { PauseCircle, PlayCircle } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useAppTheme } from '../styles/ThemeProvider';
import { spacing } from '../styles/theme';
import type { AudioSegment } from '../types';
import { Card } from './Card';
import { Typography } from './Typography';

interface Props {
    segments: AudioSegment[];
}

export function FullTrackPlayer({ segments }: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const [index, setIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const player = useAudioPlayer(segments[0]?.uri ?? '');
    const status = useAudioPlayerStatus(player);

    useEffect(() => {
        if (!status.didJustFinish) return;
        const next = index + 1;
        if (next >= segments.length) {
            setIsPlaying(false);
            setIndex(0);
            return;
        }
        const nextSeg = segments[next]!;
        player.replace({ uri: nextSeg.uri });
        player.play();
        setIndex(next);
    }, [status.didJustFinish, index, player, segments]);

    const onToggle = useCallback(async () => {
        if (segments.length === 0) return;
        if (isPlaying) {
            player.pause();
            setIsPlaying(false);
            return;
        }
        if (index === 0 && (status.currentTime ?? 0) === 0) {
            player.replace({ uri: segments[0]!.uri });
        }
        player.play();
        setIsPlaying(true);
    }, [isPlaying, index, player, segments, status.currentTime]);

    if (segments.length === 0) return null;

    return (
        <Card style={styles.card}>
            <View style={styles.row}>
                <TouchableOpacity onPress={onToggle} accessibilityLabel={isPlaying ? 'Pause full track' : 'Play full track'}>
                    {isPlaying ? (
                        <PauseCircle size={28} color={colors.primary} />
                    ) : (
                        <PlayCircle size={28} color={colors.primary} />
                    )}
                </TouchableOpacity>
                <Typography variant="body2" color={colors.text} style={styles.label}>
                    Listen to full session audio
                </Typography>
                <Typography variant="caption" color={colors.textTertiary}>
                    {`${index + 1} / ${segments.length}`}
                </Typography>
            </View>
        </Card>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        card: { padding: spacing.md, borderColor: colors.border, borderWidth: 1, marginBottom: spacing.md },
        row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
        label: { flex: 1 },
    });
