import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { MaterialReference, Project, Session, SessionEntry, Template } from '../types';
export * from '../types';

// Mock initial templates
export const defaultTemplates: Template[] = [
    {
        id: 't-1',
        name: 'Competition Log',
        fields: [
            { id: 'f-1', label: 'Objective', type: 'text' },
            { id: 'f-2', label: 'Changes Made', type: 'multiline' },
            { id: 'f-3', label: 'Results', type: 'multiline' },
        ],
    },
    {
        id: 't-2',
        name: 'Research Progress',
        fields: [
            { id: 'f-4', label: 'Hypothesis', type: 'text' },
            { id: 'f-5', label: 'Observations', type: 'multiline' },
        ],
    },
];

const KEYS = {
    PROJECTS: '@amber_projects',
    SESSIONS: '@amber_sessions',
    ENTRIES: '@amber_entries',
    MATERIALS: '@amber_materials',
    SETTINGS: '@amber_settings',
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
    // Also delete associated sessions/entries to prevent orphans
    const sessions = await getSessions();
    const sessionsToDelete = sessions.filter(s => s.projectId === projectId);
    
    // We filter out the project
    const projects = await getProjects();
    const newProjects = projects.filter(p => p.id !== projectId);
    await saveItems(KEYS.PROJECTS, newProjects);

    // Filter out sessions
    const newSessions = sessions.filter(s => s.projectId !== projectId);
    await saveItems(KEYS.SESSIONS, newSessions);

    // Filter out entries
    const entries = await getEntries();
    const newEntries = entries.filter(e => e.projectId !== projectId);
    await saveItems(KEYS.ENTRIES, newEntries);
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
    const newSessions = sessions.filter(s => s.id !== id);
    await saveItems(KEYS.SESSIONS, newSessions);
    // Cleanup orphaned entries
    await deleteEntriesForSession(id);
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

// Settings
import { AppSettings } from '../types';

export const defaultSettings: AppSettings = {
    isDarkMode: true,
    videoPreference: 'ASK_EVERY_TIME'
};

export const getSettings = async (): Promise<AppSettings> => {
    try {
        const json = await AsyncStorage.getItem(KEYS.SETTINGS);
        return json ? JSON.parse(json) : defaultSettings;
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
