import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import { AiSummary, AmbientRecording, AppSettings, CandidateMoment, CaptureDraft, MaterialReference, Project, SavedExport, Session, SessionEntry, Template, UserTemplate, VideoAnalysis } from '../types';
export * from '../types';

// Mock initial templates
export const defaultTemplates: Template[] = [
    {
        id: 't-2',
        name: 'Research Progress',
        fields: [
            { id: 'f-4', label: 'Hypothesis', type: 'text' },
            { id: 'f-5', label: 'Observations', type: 'multiline' },
        ],
    },
    {
        id: 't-1',
        name: 'Competition Log',
        fields: [
            { id: 'f-1', label: 'Objective', type: 'text' },
            { id: 'f-2', label: 'Changes Made', type: 'multiline' },
            { id: 'f-3', label: 'Results', type: 'multiline' },
        ],
    },
];

export const KEYS = {
    PROJECTS: '@amber_projects',
    SESSIONS: '@amber_sessions',
    ENTRIES: '@amber_entries',
    MATERIALS: '@amber_materials',
    SETTINGS: '@amber_settings',
    USER_TEMPLATES: '@amber_user_templates',
    SAVED_EXPORTS: '@amber_saved_exports',
    CAPTURE_DRAFT: '@amber_capture_draft',
    BACKEND_TOKEN: '@amber_backend_token',
    BACKEND_URL: '@amber_backend_url',
};

export type StorageSummary = {
    projects: number;
    sessions: number;
    entries: number;
    materials: number;
};

// Generic storage helpers
async function getItems<T>(key: string): Promise<T[]> {
    try {
        const json = await AsyncStorage.getItem(key);
        return json ? JSON.parse(json) : [];
    } catch (error) {
        console.error(`Error getting items for ${key}`, error);
        return [];
    }
}

async function saveItems<T>(key: string, items: T[]): Promise<void> {
    try {
        await AsyncStorage.setItem(key, JSON.stringify(items));
    } catch (error) {
        console.error(`Error saving items for ${key}`, error);
    }
}

function getEntryUris(entry: SessionEntry): string[] {
    if (entry.type === 'note') {
        return [];
    }

    const uris = [entry.uri];

    if ('thumbnailUri' in entry && entry.thumbnailUri) {
        uris.push(entry.thumbnailUri);
    }

    return uris.filter((uri): uri is string => typeof uri === 'string' && uri.startsWith('file://'));
}

async function deleteEntryFiles(entries: SessionEntry[]): Promise<void> {
    const uris = [...new Set(entries.flatMap(getEntryUris))];

    for (const uri of uris) {
        try {
            const info = await FileSystem.getInfoAsync(uri);
            if (info.exists) {
                await FileSystem.deleteAsync(uri, { idempotent: true });
            }
        } catch (error) {
            console.warn('Could not delete media file', uri, error);
        }
    }
}

async function deleteExportFiles(): Promise<void> {
    if (!FileSystem.documentDirectory) {
        return;
    }

    const exportDirectory = `${FileSystem.documentDirectory}exports`;

    try {
        const info = await FileSystem.getInfoAsync(exportDirectory);
        if (info.exists) {
            await FileSystem.deleteAsync(exportDirectory, { idempotent: true });
        }
    } catch (error) {
        console.warn('Could not delete export files', error);
    }
}

async function deleteAmbientDir(sessionId: string): Promise<void> {
    if (!FileSystem.documentDirectory) {
        return;
    }

    const dir = `${FileSystem.documentDirectory}ambient/${sessionId}`;

    try {
        const info = await FileSystem.getInfoAsync(dir);
        if (info.exists) {
            await FileSystem.deleteAsync(dir, { idempotent: true });
        }
    } catch (error) {
        console.warn('Could not delete ambient dir', sessionId, error);
    }
}

function dirFromFileUri(uri: string): string | null {
    const index = uri.lastIndexOf('/');
    if (index < 0) return null;
    return uri.slice(0, index);
}

async function deleteAmbientRecordingFiles(recording?: AmbientRecording): Promise<void> {
    if (!recording) return;

    const dirs = [...new Set(recording.segments.map(segment => dirFromFileUri(segment.uri)).filter((dir): dir is string => !!dir))];
    for (const dir of dirs) {
        try {
            const info = await FileSystem.getInfoAsync(dir);
            if (info.exists) {
                await FileSystem.deleteAsync(dir, { idempotent: true });
            }
        } catch (error) {
            console.warn('Could not delete ambient recording dir', dir, error);
        }
    }
}

export const deleteAmbientRecording = async (recording?: AmbientRecording): Promise<void> => {
    await deleteAmbientRecordingFiles(recording);
};

async function deleteAmbientRoot(): Promise<void> {
    if (!FileSystem.documentDirectory) {
        return;
    }

    const ambientDirectory = `${FileSystem.documentDirectory}ambient`;

    try {
        const info = await FileSystem.getInfoAsync(ambientDirectory);
        if (info.exists) {
            await FileSystem.deleteAsync(ambientDirectory, { idempotent: true });
        }
    } catch (error) {
        console.warn('Could not delete ambient files', error);
    }
}

// Projects
export const getProjects = () => getItems<Project>(KEYS.PROJECTS);
export const saveProject = async (project: Project): Promise<void> => {
    const projects = await getProjects();
    const existingIndex = projects.findIndex(p => p.id === project.id);
    if (existingIndex >= 0) {
        projects[existingIndex] = project;
    } else {
        projects.push(project);
    }
    await saveItems(KEYS.PROJECTS, projects);
};

export const updateProjectTodos = async (projectId: string, todos: import('../types').Todo[]): Promise<void> => {
    const projects = await getProjects();
    const existingIndex = projects.findIndex(p => p.id === projectId);
    if (existingIndex >= 0) {
        projects[existingIndex].todos = todos;
        await saveItems(KEYS.PROJECTS, projects);
    }
};

export const archiveProject = async (projectId: string): Promise<void> => {
    const projects = await getProjects();
    const existingIndex = projects.findIndex(p => p.id === projectId);
    if (existingIndex >= 0) {
        projects[existingIndex].isArchived = true;
        await saveItems(KEYS.PROJECTS, projects);
    }
};

export const deleteProject = async (projectId: string): Promise<void> => {
    const sessions = await getSessions();
    const entries = await getEntries();
    const entriesToDelete = entries.filter(e => e.projectId === projectId);
    const sessionsToDelete = sessions.filter(s => s.projectId === projectId);

    const projects = await getProjects();
    const newProjects = projects.filter(p => p.id !== projectId);
    await saveItems(KEYS.PROJECTS, newProjects);

    const newSessions = sessions.filter(s => s.projectId !== projectId);
    await saveItems(KEYS.SESSIONS, newSessions);

    const newEntries = entries.filter(e => e.projectId !== projectId);
    await saveItems(KEYS.ENTRIES, newEntries);

    await deleteEntryFiles(entriesToDelete);
    await Promise.all(sessionsToDelete.map(session => deleteAmbientRecordingFiles(session.ambientRecording)));
    await Promise.all(sessionsToDelete.map(session => deleteAmbientDir(session.id)));
};
export const getProjectById = async (id: string): Promise<Project | undefined> => {
    const projects = await getProjects();
    return projects.find(p => p.id === id);
};

// Sessions
export const getSessions = () => getItems<Session>(KEYS.SESSIONS);
export const getSessionsForProject = async (projectId: string): Promise<Session[]> => {
    const sessions = await getSessions();
    return sessions.filter(s => s.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt);
};
export const saveSession = async (session: Session): Promise<void> => {
    const sessions = await getSessions();
    const existingIndex = sessions.findIndex(s => s.id === session.id);
    if (existingIndex >= 0) {
        sessions[existingIndex] = session;
    } else {
        sessions.push(session);
    }
    await saveItems(KEYS.SESSIONS, sessions);
};
export const getSessionById = async (id: string): Promise<Session | undefined> => {
    const sessions = await getSessions();
    return sessions.find(s => s.id === id);
};

export const deleteSession = async (id: string): Promise<void> => {
    const sessions = await getSessions();
    const entries = await getEntries();
    const session = sessions.find(s => s.id === id);
    const entriesToDelete = entries.filter(e => e.sessionId === id);

    const newSessions = sessions.filter(s => s.id !== id);
    await saveItems(KEYS.SESSIONS, newSessions);

    const newEntries = entries.filter(e => e.sessionId !== id);
    await saveItems(KEYS.ENTRIES, newEntries);

    await deleteEntryFiles(entriesToDelete);
    await deleteAmbientRecordingFiles(session?.ambientRecording);
    await deleteAmbientDir(id);
};

// Entries
export const getEntries = () => getItems<SessionEntry>(KEYS.ENTRIES);
export const getEntriesForSession = async (sessionId: string): Promise<SessionEntry[]> => {
    const entries = await getEntries();
    return entries.filter(e => e.sessionId === sessionId).sort((a, b) => a.timestamp - b.timestamp);
};
export const saveEntry = async (entry: SessionEntry): Promise<void> => {
    const entries = await getEntries();
    const existingIndex = entries.findIndex(e => e.id === entry.id);
    // Add base properties if it's new
    if (existingIndex >= 0) {
        entries[existingIndex] = entry;
    } else {
        entries.push(entry);
    }
    await saveItems(KEYS.ENTRIES, entries);
};

export const deleteEntriesForSession = async (sessionId: string): Promise<void> => {
    const entries = await getEntries();
    const newEntries = entries.filter(e => e.sessionId !== sessionId);
    await saveItems(KEYS.ENTRIES, newEntries);
};

export const getSessionSizeMb = async (sessionId: string): Promise<number> => {
    const entries = await getEntriesForSession(sessionId);
    const session = await getSessionById(sessionId);
    let totalBytes = 0;
    
    for (const entry of entries) {
        if (entry.type !== 'note' && (entry as any).uri) {
            try {
                const info = await FileSystem.getInfoAsync((entry as any).uri);
                if (info.exists && info.size) {
                    totalBytes += info.size;
                }
            } catch (error) {
                console.warn('Could not get size for entry', entry.id, error);
            }
        }
    }

    for (const segment of session?.ambientRecording?.segments ?? []) {
        try {
            const info = await FileSystem.getInfoAsync(segment.uri);
            if (info.exists && info.size) {
                totalBytes += info.size;
            }
        } catch (error) {
            console.warn('Could not get size for ambient segment', segment.id, error);
        }
    }
    
    return totalBytes / (1024 * 1024);
};

// Materials
export const getMaterials = () => getItems<MaterialReference>(KEYS.MATERIALS);
export const getMaterialsForProject = async (projectId: string): Promise<MaterialReference[]> => {
    const materials = await getMaterials();
    return materials.filter(m => m.projectId === projectId);
};
export const saveMaterial = async (material: MaterialReference): Promise<void> => {
    const materials = await getMaterials();
    materials.push(material);
    await saveItems(KEYS.MATERIALS, materials);
};

// User Templates
export const getUserTemplates = () => getItems<UserTemplate>(KEYS.USER_TEMPLATES);

export const saveUserTemplate = async (template: UserTemplate): Promise<void> => {
    const templates = await getUserTemplates();
    const idx = templates.findIndex(t => t.id === template.id);
    if (idx >= 0) templates[idx] = template; else templates.push(template);
    await saveItems(KEYS.USER_TEMPLATES, templates);
};

export const deleteUserTemplate = async (id: string): Promise<void> => {
    const templates = await getUserTemplates();
    await saveItems(KEYS.USER_TEMPLATES, templates.filter(t => t.id !== id));
};

// Saved Exports
export const getSavedExports = async (): Promise<SavedExport[]> => {
    const exports = await getItems<SavedExport>(KEYS.SAVED_EXPORTS);
    return exports.sort((a, b) => b.createdAt - a.createdAt);
};

export const saveSavedExport = async (exportRecord: SavedExport): Promise<void> => {
    const exports = await getSavedExports();
    const next = [exportRecord, ...exports.filter(item => item.id !== exportRecord.id)].slice(0, 50);
    await saveItems(KEYS.SAVED_EXPORTS, next);
};

export const deleteSavedExport = async (id: string): Promise<void> => {
    const exports = await getSavedExports();
    await saveItems(KEYS.SAVED_EXPORTS, exports.filter(item => item.id !== id));
};

// Capture Draft
export const getCaptureDraft = async (): Promise<CaptureDraft | null> => {
    try {
        const json = await AsyncStorage.getItem(KEYS.CAPTURE_DRAFT);
        return json ? JSON.parse(json) as CaptureDraft : null;
    } catch (error) {
        console.error('Error getting capture draft', error);
        return null;
    }
};

export const saveCaptureDraft = async (draft: CaptureDraft): Promise<void> => {
    try {
        await AsyncStorage.setItem(KEYS.CAPTURE_DRAFT, JSON.stringify(draft));
    } catch (error) {
        console.error('Error saving capture draft', error);
    }
};

export const clearCaptureDraft = async (): Promise<void> => {
    try {
        await AsyncStorage.removeItem(KEYS.CAPTURE_DRAFT);
    } catch (error) {
        console.error('Error clearing capture draft', error);
    }
};

export const updateEntryTranscript = async (
    sessionId: string,
    entryId: string,
    transcript: string,
    status: 'pending' | 'complete' | 'failed',
): Promise<void> => {
    const draft = await getCaptureDraft();
    if (draft) {
        const idx = draft.entries.findIndex(entry => entry.id === entryId);
        if (idx >= 0 && draft.entries[idx]?.type === 'audio') {
            draft.entries[idx] = {
                ...draft.entries[idx],
                transcript: transcript || (draft.entries[idx] as { transcript?: string }).transcript,
                transcriptionStatus: status,
            } as typeof draft.entries[number];
            await saveCaptureDraft(draft);
        }
    }

    const entries = await getEntries();
    const idx = entries.findIndex(entry => entry.sessionId === sessionId && entry.id === entryId);
    if (idx >= 0 && entries[idx]?.type === 'audio') {
        entries[idx] = {
            ...entries[idx],
            transcript: transcript || (entries[idx] as { transcript?: string }).transcript,
            transcriptionStatus: status,
        } as SessionEntry;
        await saveItems(KEYS.ENTRIES, entries);
    }
};

export const updateEntryCaption = async (
    sessionId: string,
    entryId: string,
    caption: { aiCaption?: string; aiFrameCaptions?: { timestampMs: number; caption: string }[] },
): Promise<void> => {
    const isMedia = (entry?: SessionEntry): boolean => entry?.type === 'photo' || entry?.type === 'video';

    const draft = await getCaptureDraft();
    if (draft) {
        const idx = draft.entries.findIndex(entry => entry.id === entryId);
        if (idx >= 0 && isMedia(draft.entries[idx] as SessionEntry)) {
            draft.entries[idx] = {
                ...draft.entries[idx],
                ...caption,
            } as typeof draft.entries[number];
            await saveCaptureDraft(draft);
        }
    }

    const entries = await getEntries();
    const idx = entries.findIndex(entry => entry.sessionId === sessionId && entry.id === entryId);
    if (idx >= 0 && isMedia(entries[idx])) {
        entries[idx] = {
            ...entries[idx],
            ...caption,
        } as SessionEntry;
        await saveItems(KEYS.ENTRIES, entries);
    }
};

export const discardCaptureDraft = async (): Promise<void> => {
    try {
        const draft = await getCaptureDraft();
        await deleteAmbientRecordingFiles(draft?.ambientRecording);
        await AsyncStorage.removeItem(KEYS.CAPTURE_DRAFT);
    } catch (error) {
        console.error('Error discarding capture draft', error);
    }
};

export const finalizeCaptureDraft = async (draft: CaptureDraft, projectId: string): Promise<Session> => {
    const session: Session = {
        id: `s-${Date.now()}`,
        projectId,
        title: draft.title,
        createdAt: draft.createdAt,
        ambientRecording: draft.ambientRecording,
        candidateMoments: draft.candidateMoments,
    };

    await saveSession(session);

    for (const draftEntry of draft.entries) {
        const entry: SessionEntry = {
            ...draftEntry,
            sessionId: session.id,
            projectId,
        } as SessionEntry;
        await saveEntry(entry);
    }

    await clearCaptureDraft();

    return session;
};

// Initialize Mock Data if empty
export const initializeMockData = async () => {
    const projects = await getProjects();
    if (projects.length === 0) {
        const mockProject: Project = {
            id: 'p-1',
            name: 'Rover Chassis V2',
            description: 'Iterative design of the lighter aluminum chassis.',
            tags: ['hardware', 'robotics'],
            createdAt: Date.now() - 86400000 * 2,
        };
        await saveProject(mockProject);

        const mockSession: Session = {
            id: 's-1',
            projectId: 'p-1',
            title: 'Initial Weight Test',
            createdAt: Date.now() - 86400000,
        };
        await saveSession(mockSession);

        const mockNote: SessionEntry = {
            id: 'e-1',
            sessionId: 's-1',
            projectId: 'p-1',
            type: 'note',
            text: 'The joints are bowing under 5kg load. Need to add cross-bracing.',
            timestamp: Date.now() - 86400000 + 1000,
            label: 'Observation',
        };
        await saveEntry(mockNote);
    }
};

export const addSampleContent = async (): Promise<void> => {
    const now = Date.now();
    const projectId = `p-${now}`;
    const sessionId = `s-${now}`;

    const sampleProject: Project = {
        id: projectId,
        name: `Test Project ${new Date(now).toLocaleDateString()}`,
        description: 'Sample project added from storage settings for testing and cleanup.',
        tags: ['sample', 'test'],
        createdAt: now,
        todos: [
            { id: `td-${now}-1`, text: 'Review captured media', completed: false },
            { id: `td-${now}-2`, text: 'Summarize observations', completed: true },
        ],
    };

    const sampleSession: Session = {
        id: sessionId,
        projectId,
        title: 'Sample Storage Session',
        createdAt: now + 1000,
    };

    const sampleEntries: SessionEntry[] = [
        {
            id: `e-${now}-1`,
            sessionId,
            projectId,
            type: 'note',
            text: 'Sample observation added from the storage section.',
            timestamp: now + 2000,
            label: 'Observation',
        },
        {
            id: `e-${now}-2`,
            sessionId,
            projectId,
            type: 'note',
            text: 'Delete this content from Settings to verify storage cleanup works.',
            timestamp: now + 3000,
            label: 'Cleanup Check',
        },
    ];

    const sampleMaterial: MaterialReference = {
        id: `m-${now}`,
        projectId,
        title: 'Sample Reference',
        type: 'note',
        content: 'Sample material created from the storage section.',
    };

    await saveProject(sampleProject);
    await saveSession(sampleSession);
    for (const entry of sampleEntries) {
        await saveEntry(entry);
    }
    await saveMaterial(sampleMaterial);
};

export const clearStoredContent = async (): Promise<void> => {
    const entries = await getEntries();

    await deleteEntryFiles(entries);
    await deleteExportFiles();
    await deleteAmbientRoot();
    await AsyncStorage.multiRemove([
        KEYS.PROJECTS,
        KEYS.SESSIONS,
        KEYS.ENTRIES,
        KEYS.MATERIALS,
        KEYS.SAVED_EXPORTS,
    ]);
};

export const getStorageSummary = async (): Promise<StorageSummary> => {
    const [projects, sessions, entries, materials] = await Promise.all([
        getProjects(),
        getSessions(),
        getEntries(),
        getMaterials(),
    ]);

    return {
        projects: projects.length,
        sessions: sessions.length,
        entries: entries.length,
        materials: materials.length,
    };
};

export const defaultSettings: AppSettings = {
    isDarkMode: true,
    videoPreference: 'ASK_EVERY_TIME',
    aiEnabled: false,
};

export const getSettings = async (): Promise<AppSettings> => {
    try {
        const json = await AsyncStorage.getItem(KEYS.SETTINGS);
        if (!json) return defaultSettings;
        // Merge so older stored shapes pick up new defaults safely.
        return { ...defaultSettings, ...JSON.parse(json) };
    } catch {
        return defaultSettings;
    }
};

export const saveSettings = async (settings: AppSettings): Promise<void> => {
    try {
        await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    } catch (error) {
        console.error('Error saving settings', error);
    }
};

// Backend token (Phase 0)
export const getBackendToken = async (): Promise<string | null> => {
    try {
        return await AsyncStorage.getItem(KEYS.BACKEND_TOKEN);
    } catch {
        return null;
    }
};

export const setBackendToken = async (token: string | null): Promise<void> => {
    try {
        if (token == null || token.trim() === '') {
            await AsyncStorage.removeItem(KEYS.BACKEND_TOKEN);
        } else {
            await AsyncStorage.setItem(KEYS.BACKEND_TOKEN, token.trim());
        }
    } catch (error) {
        console.error('Error saving backend token', error);
    }
};

export const getBackendUrlOverride = async (): Promise<string | null> => {
    try {
        return await AsyncStorage.getItem(KEYS.BACKEND_URL);
    } catch {
        return null;
    }
};

export const setBackendUrlOverride = async (url: string | null): Promise<void> => {
    try {
        const normalized = url?.trim().replace(/\/+$/, '') ?? '';
        if (!normalized) {
            await AsyncStorage.removeItem(KEYS.BACKEND_URL);
        } else {
            await AsyncStorage.setItem(KEYS.BACKEND_URL, normalized);
        }
    } catch (error) {
        console.error('Error saving backend URL', error);
    }
};

export const saveAiSummary = async (sessionId: string, summary: AiSummary): Promise<void> => {
    const session = await getSessionById(sessionId);
    if (!session) return;
    await saveSession({ ...session, aiSummary: summary });
};

export const saveCandidateMoments = async (sessionId: string, moments: CandidateMoment[]): Promise<void> => {
    const session = await getSessionById(sessionId);
    if (!session) return;

    const byId = new Map<string, CandidateMoment>();
    for (const moment of session.candidateMoments ?? []) byId.set(moment.id, moment);
    for (const moment of moments) byId.set(moment.id, { ...byId.get(moment.id), ...moment });

    await saveSession({
        ...session,
        candidateMoments: Array.from(byId.values()).sort((a, b) => a.detectedAt - b.detectedAt),
    });
};

export const saveVideoAnalysis = async (sessionId: string, analyses: VideoAnalysis[]): Promise<void> => {
    const session = await getSessionById(sessionId);
    if (!session) return;
    await saveSession({ ...session, videoAnalysis: analyses });
};

export const denormalizeScoresToEntries = async (sessionId: string, scores: { id: string; score: number; oneLiner: string }[]): Promise<void> => {
    if (scores.length === 0) return;
    const session = await getSessionById(sessionId);
    if (!session?.candidateMoments?.length) return;

    const byId = new Map(scores.map(score => [score.id, score]));
    const updated = session.candidateMoments.map(moment => {
        const score = byId.get(moment.id);
        return score
            ? { ...moment, score: score.score, oneLiner: score.oneLiner, scoredAt: Date.now() }
            : moment;
    });

    await saveSession({ ...session, candidateMoments: updated });
};

export const saveAmbientRecording = async (sessionId: string, recording: AmbientRecording): Promise<void> => {
    const session = await getSessionById(sessionId);
    if (!session) return;
    await saveSession({ ...session, ambientRecording: recording });
};
