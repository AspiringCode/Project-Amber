export interface Todo {
  id: string;
  text: string;
  completed: boolean;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  tags: string[];
  createdAt: number;
  isArchived?: boolean;
  todos?: Todo[];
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
  thumbnailUri?: string;
  durationMs?: number;
  aiCaption?: string;
  aiFrameCaptions?: { timestampMs: number; caption: string }[];
}

export interface AudioEntry extends BaseEntry {
  type: 'audio';
  uri?: string; // present for legacy / ambient-OFF entries
  transcript?: string; // Mocked for MVP
  ambientSegmentRef?: { startMs: number; endMs: number }; // present for ambient-ON slice entries
  transcriptionStatus?: 'pending' | 'complete' | 'failed';
}

export interface NoteEntry extends BaseEntry {
  type: 'note';
  text: string;
}

export type SessionEntry = MediaEntry | AudioEntry | NoteEntry;

export type DraftMediaEntry = Omit<MediaEntry, 'sessionId' | 'projectId'>;
export type DraftAudioEntry = Omit<AudioEntry, 'sessionId' | 'projectId'>;
export type DraftNoteEntry = Omit<NoteEntry, 'sessionId' | 'projectId'>;
export type DraftSessionEntry = DraftMediaEntry | DraftAudioEntry | DraftNoteEntry;

export interface AudioSegment {
  id: string; // 'seg-0', 'seg-1', ...
  uri: string; // file:// path under documentDirectory/ambient/<sessionId>/
  startedAt: number; // wall-clock ms when chunk recording started
  startOffsetMs: number; // cumulative offset into the LOGICAL timeline
  durationMs: number;
  sequenceIndex: number;
}

export type AmbientStatus = 'idle' | 'recording' | 'stopped' | 'interrupted';

export interface AmbientRecording {
  startedAt: number;
  totalDurationMs: number;
  segments: AudioSegment[];
  status: AmbientStatus;
  interruptedAt?: number;
}

export type MomentKind = 'entry' | 'vad_peak' | 'keyword_hit';

export interface CandidateMoment {
  id: string;
  kind: MomentKind;
  detectedAt: number;
  startMs?: number;
  endMs?: number;
  refEntryId?: string;
  text?: string;
  keywordsHit?: string[];
  loudnessDb?: number;
  score?: number;
  oneLiner?: string;
  scoredAt?: number;
}

export interface VideoAnalysisFrame {
  timestampMs: number;
  sharpness: number;
  sceneDelta: number;
  motion: number;
  ocrText?: string;
  haikuScore: number;
  haikuOneLiner: string;
}

export interface VideoAnalysis {
  entryId: string;
  audioMoments: CandidateMoment[];
  selectedFrames: VideoAnalysisFrame[];
  analyzedAt: number;
}

export interface Session {
  id: string;
  projectId: string;
  title: string;
  createdAt: number;
  ignored?: boolean;
  // Phase 0 additions for AI backend
  startContext?: string;
  serverSessionId?: string;
  aiSummary?: AiSummary;
  ambientRecording?: AmbientRecording;
  candidateMoments?: CandidateMoment[];
  videoAnalysis?: VideoAnalysis[];
}

export type AiSummaryStatus =
  | 'idle'
  | 'registering'
  | 'generating'
  | 'persisting'
  | 'final'
  | 'error'
  | 'cancelled'
  | 'draft'
  | 'pending';

export interface AiSummary {
  sections: { title: string; lines: string[] }[];
  updatedAt: number;
  status: AiSummaryStatus;
  templateId?: string;
  inputTokens?: number;
  outputTokens?: number;
  errorMessage?: string;
  errorCode?: string;
  idempotencyKey?: string;
  attemptStartedAt?: number;
  highlights?: { title: string; lines: string[] }[];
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

export interface UserTemplate {
  id: string;
  name: string;
  description?: string;
  fields: TemplateField[];
  createdAt: number;
}

export interface SavedExport {
  id: string;
  projectId: string;
  projectName: string;
  formatId: string;
  formatName: string;
  fileName: string;
  fileUri: string;
  createdAt: number;
  sessionCount: number;
  entryCount: number;
}

export interface MaterialReference {
  id: string;
  projectId: string;
  title: string;
  type: 'link' | 'note';
  content: string; // url or text note
  tags?: string[];
}

export type VideoPreference = 'SAVE_ALL' | 'EXTRACT_FRAMES' | 'ASK_EVERY_TIME';

export interface AppSettings {
  isDarkMode: boolean;
  videoPreference: VideoPreference;
  // Phase 0 additions
  aiEnabled: boolean;
  aiConsentAcceptedAt?: number;
  aiConsentVersion?: number;
}

export interface CaptureDraft {
  title: string;
  createdAt: number;
  projectId?: string;
  entries: DraftSessionEntry[];
  ambientRecording?: AmbientRecording;
  candidateMoments?: CandidateMoment[];
}
