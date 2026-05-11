import { getEntriesForSession, getSessions, updateEntryTranscript } from '../store/storage';
import type { AudioEntry } from '../types';
import { transcribeAudio } from './transcribe';

export async function resumePendingTranscriptions(): Promise<void> {
    const sessions = await getSessions();
    for (const session of sessions) {
        const entries = await getEntriesForSession(session.id);
        const pending = entries.filter(
            (entry): entry is AudioEntry => entry.type === 'audio' && entry.transcriptionStatus === 'pending',
        );
        for (const entry of pending) {
            if (!entry.uri) {
                await updateEntryTranscript(session.id, entry.id, '', 'failed');
                continue;
            }
            try {
                const result = await transcribeAudio(entry.uri, 'audio/mp4');
                await updateEntryTranscript(session.id, entry.id, result.transcript || '', 'complete');
            } catch {
                await updateEntryTranscript(session.id, entry.id, '', 'failed');
            }
        }
    }
}
