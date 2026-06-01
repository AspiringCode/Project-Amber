import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Copy, Download } from 'lucide-react-native';
import * as FileSystem from 'expo-file-system/legacy';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Clipboard, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { AmbientSlicePlayer } from '../../src/components/AmbientSlicePlayer';
import { HighlightsCard } from '../../src/components/HighlightsCard';
import { SummaryProgress } from '../../src/components/SummaryProgress';
import { Typography } from '../../src/components/Typography';
import { requestSummary, type ProgressEvent, type ProgressStep } from '../../src/api/summarize';
import { cancelSummary, hasGeneratableContent, isSummaryInFlight } from '../../src/api/summaryQueue';
import { useSummaryPolling } from '../../src/api/useSummaryPolling';
import { useAppTheme } from '../../src/styles/ThemeProvider';
import { AudioEntry, defaultTemplates, NoteEntry, Session, SessionEntry, getEntriesForSession, getSessionById } from '../../src/store/storage';
import { radius, spacing } from '../../src/styles/theme';

type SummarySection = {
    title: string;
    lines: string[];
};

type StepState = { status: 'pending' | 'started' | 'completed' | 'failed'; elapsedMs?: number };
const STEP_KEYS: ProgressStep[] = ['transcribe', 'analyze', 'summarize'];
const STUB_LINE = 'No matching observations captured.';

function initialProgressSteps(): Record<ProgressStep, StepState> {
    return {
        transcribe: { status: 'pending' },
        analyze: { status: 'pending' },
        summarize: { status: 'pending' },
    };
}

function hasUsefulSummaryLines(section: SummarySection): boolean {
    return section.lines.some(line => line.trim() && line.trim() !== STUB_LINE);
}

function mergeAiSectionsWithFallback(aiSections: SummarySection[], fallbackSections: SummarySection[]): SummarySection[] {
    const fallbackByTitle = new Map(fallbackSections.map(section => [section.title, section]));
    return aiSections.map(section => {
        if (hasUsefulSummaryLines(section)) return section;
        const fallback = fallbackByTitle.get(section.title);
        return fallback && hasUsefulSummaryLines(fallback) ? fallback : section;
    });
}

export default function ExportSummaryScreen() {
    const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
    const { colors, settings } = useAppTheme();
    const styles = createStyles(colors);
    const [session, setSession] = useState<Session | null>(null);
    const [entries, setEntries] = useState<SessionEntry[]>([]);
    const [copied, setCopied] = useState(false);
    const [savedFileUri, setSavedFileUri] = useState<string | null>(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(defaultTemplates[0]?.id ?? null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [generateError, setGenerateError] = useState<string | null>(null);
    const [steps, setSteps] = useState<Record<ProgressStep, StepState>>(initialProgressSteps);

    const handleProgress = useCallback((event: ProgressEvent) => {
        setSteps(prev => ({
            ...prev,
            [event.step]: { status: event.status, elapsedMs: event.elapsedMs },
        }));
    }, []);

    const loadData = useCallback(async () => {
        if (!sessionId) return;
        const s = await getSessionById(sessionId);
        if (s) {
            setSession(s);
            const e = await getEntriesForSession(s.id);
            setEntries(e);
        }
    }, [sessionId]);

    useFocusEffect(useCallback(() => {
        void loadData();
    }, [loadData]));

    useSummaryPolling(session, settings.aiEnabled, setSession);

    useEffect(() => {
        if (!settings.aiEnabled && session && isSummaryInFlight(session.id)) {
            cancelSummary(session.id);
            void loadData();
        }
    }, [settings.aiEnabled, session, loadData]);

    const selectedTemplate = defaultTemplates.find(template => template.id === selectedTemplateId) ?? null;
    const activeAiSummary = session?.aiSummary && (!selectedTemplate || session.aiSummary.templateId === selectedTemplate.id)
        ? session.aiSummary
        : null;

    const getObservationLines = (): string[] =>
        entries.map(entry => {
            const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            if (entry.type === 'note') {
                return `[${time}] Note: ${(entry as NoteEntry).text}`;
            }

            if (entry.type === 'audio') {
                return `[${time}] Voice Note: ${(entry as AudioEntry).transcript || 'No transcript captured'}`;
            }

            if (entry.type === 'photo') {
                return `[${time}] Captured Visual: [Photo] ${entry.label || 'Untitled capture'}`;
            }

            return `[${time}] Captured Visual: [Video] ${entry.label || 'Untitled capture'}`;
        });

    const visualObservationLines = (): string[] =>
        entries
            .filter(entry => entry.type === 'photo' || entry.type === 'video')
            .map(entry => {
                const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const kind = entry.type === 'photo' ? 'Photo' : 'Video';
                const caption = 'aiCaption' in entry ? entry.aiCaption : undefined;
                return `[${time}] ${kind}: ${caption || entry.label || 'Captured visual evidence'}`;
            });

    const getRawFallbackSections = (): SummarySection[] => {
        const observationLines = getObservationLines();
        const visualLines = visualObservationLines();

        if (!selectedTemplate) {
            return [
                { title: 'Objective / Context', lines: ['Autogenerated from session start context.'] },
                { title: 'Work & Observations', lines: observationLines.length ? observationLines : ['No entries logged during this session.'] },
                { title: 'Decisions & Reasoning', lines: ['AI structured reasoning extracted from audio and notes.'] },
                { title: 'Next Steps', lines: ['Pending manual input or AI generation.'] },
            ];
        }

        return selectedTemplate.fields.map(field => {
            const normalized = field.label.toLowerCase();

            if (normalized.includes('objective') || normalized.includes('hypothesis')) {
                return {
                    title: field.label,
                    lines: visualLines.length ? visualLines : ['Autogenerated from session context and captured activity.'],
                };
            }

            if (normalized.includes('result') || normalized.includes('observation') || normalized.includes('change')) {
                return {
                    title: field.label,
                    lines: observationLines.length ? observationLines : ['No matching entries captured yet.'],
                };
            }

            return {
                title: field.label,
                lines: ['Pending structured export content.'],
            };
        });
    };

    const getRenderedSections = (): SummarySection[] => {
        const fallbackSections = getRawFallbackSections();
        if (settings.aiEnabled && activeAiSummary?.status === 'final') {
            return mergeAiSectionsWithFallback(activeAiSummary.sections, fallbackSections);
        }

        return fallbackSections;
    };

    const getFullRawText = () => {
        if (!session) return '';

        const sections = getRenderedSections();
        let generated = `# Documentation Summary: ${session.title}\n`;
        generated += `Date: ${new Date(session.createdAt).toLocaleDateString()}\n`;
        generated += `Template: ${selectedTemplate?.name || 'Standard Summary'}\n\n`;

        sections.forEach(section => {
            generated += `## ${section.title}\n`;
            generated += `${section.lines.map(line => `- ${line}`).join('\n')}\n\n`;
        });

        return generated.trimEnd();
    };

    const handleGenerateSummary = async () => {
        if (!session || !selectedTemplate) return;

        setGenerateError(null);
        setIsGenerating(true);
        setSteps(initialProgressSteps());

        try {
            const summary = await requestSummary({ session, entries, template: selectedTemplate }, handleProgress);
            setSession({ ...session, aiSummary: summary });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Could not generate summary.';
            setGenerateError(message);
            await loadData();
        } finally {
            setIsGenerating(false);
        }
    };

    const handleCopy = () => {
        Clipboard.setString(getFullRawText());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleSave = async () => {
        if (!session || !FileSystem.documentDirectory) {
            Alert.alert('Save failed', 'Document storage is unavailable on this device.');
            return;
        }

        try {
            const exportDirectory = `${FileSystem.documentDirectory}exports/`;
            await FileSystem.makeDirectoryAsync(exportDirectory, { intermediates: true });

            const safeTitle = session.title.replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'session-summary';
            const fileUri = `${exportDirectory}${safeTitle}-${session.id}.md`;
            await FileSystem.writeAsStringAsync(fileUri, getFullRawText());

            setSavedFileUri(fileUri);
            Alert.alert('Saved', `Summary saved to ${fileUri}`);
        } catch (error) {
            console.error('Failed to save summary', error);
            Alert.alert('Save failed', 'Could not save the summary file.');
        }
    };

    if (!session) return null;

    const sections = getRenderedSections();
    const summaryError = generateError ?? activeAiSummary?.errorMessage ?? null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Button variant="ghost" title="" icon={<ArrowLeft size={24} color={colors.text} />} onPress={() => router.back()} style={{ paddingHorizontal: 0 }} />
                <Typography variant="h3">Generated Summary</Typography>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
                <View style={{ marginBottom: spacing.md }}>
                    <Typography variant="h2" style={{ marginBottom: spacing.xs }}>{session.title}</Typography>
                    <Typography variant="body2" color={colors.textSecondary}>Date: {new Date(session.createdAt).toLocaleDateString()}</Typography>
                </View>

                <Card style={styles.summaryCard}>
                    <Typography variant="h3" style={{ marginBottom: spacing.sm }}>Export Template</Typography>
                    <View style={styles.templateRow}>
                        {defaultTemplates.map(template => (
                            <Button
                                key={template.id}
                                title={template.name}
                                variant={selectedTemplateId === template.id ? 'primary' : 'secondary'}
                                onPress={() => setSelectedTemplateId(template.id)}
                                style={styles.templateButton}
                            />
                        ))}
                    </View>
                </Card>

                {(() => {
                    const sliceEntries = entries.filter(
                        (entry): entry is AudioEntry & { ambientSegmentRef: { startMs: number; endMs: number } } =>
                            entry.type === 'audio' && !!(entry as AudioEntry).ambientSegmentRef,
                    );
                    if (sliceEntries.length === 0 || !session.ambientRecording) return null;

                    return (
                        <Card style={styles.summaryCard}>
                            <Typography variant="h3" style={{ marginBottom: spacing.sm }}>Audio notes</Typography>
                            {sliceEntries.map(entry => (
                                <View key={entry.id} style={{ marginBottom: spacing.sm }}>
                                    <AmbientSlicePlayer
                                        segments={session.ambientRecording!.segments}
                                        startMs={entry.ambientSegmentRef.startMs}
                                        endMs={entry.ambientSegmentRef.endMs}
                                    />
                                    {entry.transcript ? (
                                        <Typography variant="caption" color={colors.textSecondary} style={{ marginTop: 4 }}>
                                            {`"${entry.transcript}"`}
                                        </Typography>
                                    ) : null}
                                </View>
                            ))}
                        </Card>
                    );
                })()}

                {settings.aiEnabled ? (() => {
                    const status = activeAiSummary?.status ?? 'idle';
                    const running = status === 'registering' || status === 'generating' || status === 'persisting' || status === 'pending';
                    const generatable = hasGeneratableContent(entries);

                    if (!generatable) {
                        return (
                            <Card style={styles.summaryCard}>
                                <Typography variant="h3" style={{ marginBottom: spacing.sm }}>AI Summary</Typography>
                                <Typography variant="body2" color={colors.textSecondary}>
                                    Add a note, audio recording, photo, or video to enable AI summary.
                                </Typography>
                            </Card>
                        );
                    }

                    if (isGenerating) {
                        return (
                            <Card style={styles.summaryCard}>
                                <Typography variant="h3" style={{ marginBottom: spacing.sm }}>AI Summary</Typography>
                                {STEP_KEYS.map(step => {
                                    const state = steps[step];
                                    const label = step === 'transcribe'
                                        ? 'Transcribing audio'
                                        : step === 'analyze'
                                            ? 'Analyzing video frames'
                                            : 'Writing summary';
                                    const elapsed = state.elapsedMs ? ` (${(state.elapsedMs / 1000).toFixed(1)}s)` : '';
                                    return (
                                        <View key={step} style={styles.progressStep}>
                                            <View style={[
                                                styles.progressDot,
                                                state.status === 'completed' ? styles.progressDotDone
                                                    : state.status === 'failed' ? styles.progressDotFailed
                                                        : state.status === 'started' ? styles.progressDotActive
                                                            : null,
                                            ]} />
                                            <Typography variant="body2" color={colors.textSecondary} style={styles.progressText}>
                                                {`${label} - ${state.status}${elapsed}`}
                                            </Typography>
                                        </View>
                                    );
                                })}
                            </Card>
                        );
                    }

                    if (running) {
                        return (
                            <SummaryProgress
                                status={status}
                                onCancel={() => {
                                    if (session) cancelSummary(session.id);
                                    void loadData();
                                }}
                            />
                        );
                    }

                    if (status === 'error') {
                        return (
                            <SummaryProgress
                                status="error"
                                errorMessage={summaryError ?? 'Summary failed.'}
                                onRetry={() => void handleGenerateSummary()}
                            />
                        );
                    }

                    if (status === 'cancelled') {
                        return (
                            <SummaryProgress
                                status="cancelled"
                                onRetry={() => void handleGenerateSummary()}
                            />
                        );
                    }

                    if (summaryError) {
                        return (
                            <SummaryProgress
                                status="error"
                                errorMessage={summaryError}
                                onRetry={() => void handleGenerateSummary()}
                            />
                        );
                    }

                    return (
                        <Card style={styles.summaryCard}>
                            <Typography variant="h3" style={{ marginBottom: spacing.sm }}>AI Summary</Typography>
                            <Button
                                title={activeAiSummary?.status === 'final' ? 'Refresh Summary' : 'Generate Summary'}
                                variant="primary"
                                loading={isGenerating || isSummaryInFlight(session?.id ?? '')}
                                disabled={!selectedTemplate || entries.length === 0}
                                onPress={() => void handleGenerateSummary()}
                                style={styles.actionBtn}
                            />
                        </Card>
                    );
                })() : null}

                {settings.aiEnabled && activeAiSummary?.highlights && activeAiSummary.highlights.length > 0 ? (
                    <HighlightsCard highlights={activeAiSummary.highlights} />
                ) : null}

                {sections.map(section => (
                    <Card key={section.title} style={styles.summaryCard}>
                        <Typography variant="h3" style={{ marginBottom: spacing.sm }}>{section.title}</Typography>
                        {section.lines.map((line, index) => (
                            <Typography
                                key={`${section.title}-${index}`}
                                variant="body2"
                                color={colors.textSecondary}
                                style={{ marginBottom: index === section.lines.length - 1 ? 0 : spacing.sm }}
                            >
                                {`- ${line}`}
                            </Typography>
                        ))}
                    </Card>
                ))}

                {savedFileUri ? (
                    <Typography variant="caption" color={colors.textSecondary}>
                        {`Last saved file: ${savedFileUri}`}
                    </Typography>
                ) : null}
            </ScrollView>

            {/* Options / Action Bar */}
            <View style={styles.actionBar}>
                <Typography variant="h3" style={styles.optionsHeader}>Options</Typography>
                <Button
                    title={copied ? 'Copied!' : 'Copy to Clipboard'}
                    icon={copied ? <Check size={20} color="#FFF" /> : <Copy size={20} color="#FFF" />}
                    variant="primary"
                    onPress={handleCopy}
                    style={styles.actionBtn}
                />
                <Button
                    title="Save as Text File"
                    icon={<Download size={20} color="#FFF" />}
                    variant="primary"
                    onPress={handleSave}
                    style={styles.actionBtn}
                />
            </View>
        </SafeAreaView>
    );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
    StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm,
            backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border,
        },
        container: { padding: spacing.md, gap: spacing.md, paddingBottom: 100 },
        summaryCard: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
        templateRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
        },
        templateButton: {
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.md,
        },
        progressStep: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginVertical: 4,
        },
        progressDot: {
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: colors.border,
        },
        progressDotActive: {
            backgroundColor: colors.primary,
        },
        progressDotDone: {
            backgroundColor: colors.success,
        },
        progressDotFailed: {
            backgroundColor: colors.danger,
        },
        progressText: {
            flex: 1,
        },
        statusRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginBottom: spacing.sm,
        },
        errorBanner: {
            borderWidth: 1,
            borderColor: colors.danger,
            borderRadius: radius.sm,
            padding: spacing.sm,
            marginBottom: spacing.sm,
            backgroundColor: colors.background,
        },
        actionBar: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            gap: spacing.sm,
            padding: spacing.md,
            backgroundColor: colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        optionsHeader: { marginBottom: spacing.xs },
        actionBtn: { borderRadius: radius.full, width: '100%' },
        pillButton: {
            flex: 1,
            borderRadius: 100,
        }
    });
