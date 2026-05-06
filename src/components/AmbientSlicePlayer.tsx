import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { PauseCircle, PlayCircle } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { findSegmentForOffset } from '../capture/ambientRecorder';
import { useAppTheme } from '../styles/ThemeProvider';
import { spacing } from '../styles/theme';
import type { AudioSegment } from '../types';
import { Typography } from './Typography';

interface Props {
    segments: AudioSegment[];
    startMs: number;
    endMs: number;
}

export function AmbientSlicePlayer({ segments, startMs, endMs }: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles();

    const startSegment = useMemo(() => findSegmentForOffset(segments, startMs), [segments, startMs]);
    const endSegment = useMemo(
        () => findSegmentForOffset(segments, Math.max(endMs - 1, startMs)),
        [segments, endMs, startMs],
    );

    const player = useAudioPlayer(startSegment?.uri ?? '');
    const playerStatus = useAudioPlayerStatus(player);
    const [isPlaying, setIsPlaying] = useState(false);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const sliceStartInSegMs = startSegment ? startMs - startSegment.startOffsetMs : 0;
    const targetEndInSegMs = startSegment
        ? Math.min(endMs - startSegment.startOffsetMs, startSegment.durationMs)
        : 0;

    const stopPlayback = useCallback(() => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        player.pause();
        setIsPlaying(false);
    }, [player]);

    const onTap = useCallback(async () => {
        if (!startSegment) return;
        if (isPlaying) {
            stopPlayback();
            return;
        }
        player.replace({ uri: startSegment.uri });
        await player.seekTo(sliceStartInSegMs / 1000);
        player.play();
        setIsPlaying(true);
        intervalRef.current = setInterval(() => {
            if (player.currentTime * 1000 >= targetEndInSegMs) {
                stopPlayback();
            }
        }, 100);
    }, [isPlaying, player, sliceStartInSegMs, startSegment, stopPlayback, targetEndInSegMs]);

    useEffect(() => {
        if (!isPlaying) return;
        const currentMs = (playerStatus.currentTime ?? 0) * 1000;
        if (currentMs >= targetEndInSegMs || playerStatus.didJustFinish) {
            stopPlayback();
        }
    }, [isPlaying, playerStatus.currentTime, playerStatus.didJustFinish, stopPlayback, targetEndInSegMs]);

    useEffect(() => () => stopPlayback(), [stopPlayback]);

    if (!startSegment) {
        return (
            <Typography variant="caption" color={colors.textTertiary}>
                Slice unavailable (segment missing).
            </Typography>
        );
    }

    const spansChunk = startSegment.id !== endSegment?.id;

    return (
        <View style={styles.row}>
            <TouchableOpacity onPress={onTap} accessibilityLabel={isPlaying ? 'Pause slice' : 'Play slice'}>
                {isPlaying ? (
                    <PauseCircle size={28} color={colors.primary} />
                ) : (
                    <PlayCircle size={28} color={colors.primary} />
                )}
            </TouchableOpacity>
            <Typography variant="caption" color={colors.textSecondary}>
                {`Slice ${formatMmSs(startMs)} -> ${formatMmSs(endMs)}`}
                {spansChunk ? ' (truncated at chunk boundary)' : ''}
            </Typography>
        </View>
    );
}

function formatMmSs(ms: number): string {
    const total = Math.floor(ms / 1000);
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
}

const createStyles = () =>
    StyleSheet.create({
        row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    });
