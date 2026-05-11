import { AudioLines, ChevronDown, ChevronUp, Megaphone, PenLine, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    LayoutAnimation,
    Platform,
    StyleSheet,
    TouchableOpacity,
    UIManager,
    View,
} from 'react-native';

import { DraftCooldownError, requestDraftSummary } from '../api/draftSummary';
import { getLiveCandidateMoments } from '../api/momentScoringQueue';
import { useScoredMoments } from '../capture/useScoredMoments';
import { getSessionById } from '../store/storage';
import { useAppTheme } from '../styles/ThemeProvider';
import { radius, spacing } from '../styles/theme';
import type { MomentKind, Session, SessionEntry } from '../types';

import { Button } from './Button';
import { Card } from './Card';
import { Typography } from './Typography';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface Props {
    sessionId: string;
    entries: SessionEntry[];
    runningTranscript?: string;
    enabled: boolean;
    projectId?: string;
    title?: string;
    createdAt?: number;
}

const SCORE_THRESHOLD = 0.5;
const MAX_VISIBLE = 5;

const KIND_ICON: Record<MomentKind, React.ComponentType<{ size: number; color: string }>> = {
    keyword_hit: Megaphone,
    vad_peak: AudioLines,
    entry: PenLine,
};

function formatMmSs(ms: number): string {
    const total = Math.floor(ms / 1000);
    const minutes = String(Math.floor(total / 60)).padStart(2, '0');
    const seconds = String(total % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
}

export function LiveInsightsPanel({
    sessionId,
    entries,
    runningTranscript,
    enabled,
    projectId,
    title,
    createdAt,
}: Props) {
    const { colors } = useAppTheme();
    const styles = createStyles(colors);
    const scoredMoments = useScoredMoments(sessionId);

    const top = useMemo(() => {
        return scoredMoments
            .filter(moment => (moment.score ?? 0) >= SCORE_THRESHOLD)
            .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
            .slice(0, MAX_VISIBLE);
    }, [scoredMoments]);

    const [expanded, setExpanded] = useState(true);
    const [mode, setMode] = useState<'list' | 'prose'>('list');
    const [prose, setProse] = useState<string | null>(null);
    const [proseLoading, setProseLoading] = useState(false);
    const [proseError, setProseError] = useState<string | null>(null);
    const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
    const [now, setNow] = useState(Date.now());
    const prevTopLengthRef = useRef(top.length);

    useEffect(() => {
        if (top.length > prevTopLengthRef.current) {
            LayoutAnimation.configureNext({
                duration: 200,
                create: { type: 'easeInEaseOut', property: 'opacity' },
                update: { type: 'easeInEaseOut' },
            });
        }
        prevTopLengthRef.current = top.length;
    }, [top.length]);

    useEffect(() => {
        if (!cooldownEndsAt) return;
        const interval = setInterval(() => {
            setNow(Date.now());
            if (Date.now() >= cooldownEndsAt) setCooldownEndsAt(null);
        }, 500);
        return () => clearInterval(interval);
    }, [cooldownEndsAt]);

    const cooldownRemainingSec = cooldownEndsAt ? Math.max(0, Math.ceil((cooldownEndsAt - now) / 1000)) : 0;
    const canTapGenerate = !proseLoading && cooldownRemainingSec === 0;

    const handleGenerateProse = useCallback(async () => {
        setProseLoading(true);
        setProseError(null);
        try {
            const latest = await getSessionById(sessionId);
            const fallbackSession: Session = {
                id: sessionId,
                serverSessionId: sessionId,
                projectId: projectId ?? 'draft',
                title: title ?? 'Draft Session',
                createdAt: createdAt ?? Date.now(),
                candidateMoments: getLiveCandidateMoments(sessionId),
            };
            const session = latest ?? fallbackSession;
            const res = await requestDraftSummary({
                serverSessionId: session.serverSessionId ?? session.id,
                session,
                entries,
                runningTranscript,
            });
            setProse(res.prose);
            setMode('prose');
        } catch (err) {
            if (err instanceof DraftCooldownError) {
                setCooldownEndsAt(Date.now() + err.cooldownRemainingMs);
                setProseError(err.message);
            } else {
                setProseError(err instanceof Error ? err.message : 'Could not generate draft.');
            }
        } finally {
            setProseLoading(false);
        }
    }, [createdAt, entries, projectId, runningTranscript, sessionId, title]);

    if (!enabled) return null;

    const headerLabel = top.length === 0 ? 'Listening for moments...' : `${top.length} moments`;

    return (
        <Card style={styles.card}>
            <TouchableOpacity onPress={() => setExpanded(prev => !prev)} activeOpacity={0.7} style={styles.header}>
                <Sparkles size={18} color={colors.primary} />
                <Typography variant="h3" color={colors.text} style={styles.headerLabel}>
                    {`Live Insights - ${headerLabel}`}
                </Typography>
                {expanded
                    ? <ChevronUp size={20} color={colors.textSecondary} />
                    : <ChevronDown size={20} color={colors.textSecondary} />}
            </TouchableOpacity>

            {!expanded ? null : mode === 'list' ? (
                <View style={styles.body}>
                    {top.length === 0 ? (
                        <Typography variant="body2" color={colors.textTertiary}>
                            No high-importance moments yet. Speak naturally and keyword or audio peaks will appear here.
                        </Typography>
                    ) : (
                        top.map(moment => {
                            const Icon = KIND_ICON[moment.kind];
                            const time = formatMmSs(moment.startMs ?? 0);
                            const text = (moment.oneLiner && moment.oneLiner.trim())
                                || (moment.text ? moment.text.slice(0, 80) : '(no transcript)');
                            return (
                                <View key={moment.id} style={styles.row}>
                                    <Icon size={16} color={colors.primary} />
                                    <Typography variant="caption" color={colors.textSecondary} style={styles.time}>
                                        {time}
                                    </Typography>
                                    <Typography variant="body2" color={colors.text} style={styles.oneLiner}>
                                        {text}
                                    </Typography>
                                </View>
                            );
                        })
                    )}
                    {proseError ? (
                        <Typography variant="caption" color={colors.danger} style={styles.error}>
                            {proseError}
                        </Typography>
                    ) : null}
                    <Button
                        title={
                            proseLoading
                                ? 'Asking Claude...'
                                : cooldownRemainingSec > 0
                                    ? `Wait ${cooldownRemainingSec}s`
                                    : 'Generate so-far summary'
                        }
                        variant="secondary"
                        onPress={() => void handleGenerateProse()}
                        disabled={!canTapGenerate}
                        loading={proseLoading}
                        style={styles.cta}
                    />
                </View>
            ) : (
                <View style={styles.body}>
                    {proseLoading ? (
                        <View style={styles.proseLoadingRow}>
                            <ActivityIndicator color={colors.primary} />
                            <Typography variant="body2" color={colors.textSecondary}>Asking Claude...</Typography>
                        </View>
                    ) : (
                        <Typography variant="body1" color={colors.text}>
                            {prose ?? ''}
                        </Typography>
                    )}
                    <Typography variant="caption" color={colors.textTertiary} style={styles.disclaimer}>
                        Draft based on the session so far.
                    </Typography>
                    <Button
                        title="Show moments"
                        variant="ghost"
                        onPress={() => setMode('list')}
                        style={styles.cta}
                    />
                </View>
            )}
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
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
        },
        headerLabel: { flex: 1 },
        body: { gap: spacing.sm, marginTop: spacing.sm },
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
        },
        time: { width: 48 },
        oneLiner: { flex: 1 },
        cta: { borderRadius: radius.full, alignSelf: 'stretch', marginTop: spacing.xs },
        error: { marginTop: spacing.xs },
        proseLoadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
        disclaimer: { marginTop: spacing.xs },
    });
