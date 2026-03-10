export interface Project {
  id: string;
  name: string;
  description: string;
  tags: string[];
  createdAt: number;
}

export type EntryType = 'photo' | 'video' | 'audio' | 'note';

export interface BaseEntry {
  id: string;
  sessionId: string;
  projectId: string; // denormalized for easier querying
  type: EntryType;
  timestamp: number;
  label?: string; // e.g., "prototype revision", "observation"
}

export interface MediaEntry extends BaseEntry {
  type: 'photo' | 'video';
  uri: string;
}

export interface AudioEntry extends BaseEntry {
  type: 'audio';
  uri: string;
  transcript?: string; // Mocked for MVP
}

export interface NoteEntry extends BaseEntry {
  type: 'note';
  text: string;
}

export type SessionEntry = MediaEntry | AudioEntry | NoteEntry;

export interface Session {
  id: string;
  projectId: string;
  title: string;
  createdAt: number;
}

export interface TemplateField {
  id: string;
  label: string;
  type: 'text' | 'multiline';
}

export interface Template {
  id: string;
  name: string;
  fields: TemplateField[];
}

export interface MaterialReference {
  id: string;
  projectId: string;
  title: string;
  type: 'link' | 'note';
  content: string; // url or text note
  tags?: string[];
}
