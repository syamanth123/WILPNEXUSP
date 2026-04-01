// ─── Shared types for Nexus AI Tutor chat ───

export interface ChatSource {
  fileName: string;
  chapter?: string;
  subtopic?: string;
  relevance?: 'high' | 'medium' | 'low' | number;
  kbId?: string;
  snippet?: string;
  summary?: string;
  page?: number;
  section?: string;
  workspace?: string;
  fileType?: string;
  sourceLabel?: string;
  confidenceLabel?: 'high' | 'medium' | 'low';
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: Date;
  sources?: ChatSource[];
  isError?: boolean;
}

export interface ChatMessageActionState {
  isLoading?: boolean;
  isSearchingKnowledgeBase?: boolean;
  isPostingDoubt?: boolean;
  showActions?: boolean;
}

export interface ChatMessageActionHandlers {
  onRetry?: () => void;
  onSearchKnowledgeBase?: () => void;
  onViewReferences?: () => void;
  onPostAsDoubt?: () => void;
}

export type TutorUiMessageType = 'user' | 'assistant_general' | 'assistant_kb';

export type TutorUiSender = 'user' | 'assistant';

export interface TutorUiFileMetadata {
  fileName: string;
  fileType?: string;
  workspace?: string;
  kbId?: string;
}

export interface TutorUiMessage {
  id: string;
  sender: TutorUiSender;
  messageType: TutorUiMessageType;
  content: string;
  createdAt: string;
  isError?: boolean;
  noMatch?: boolean;
  provider?: 'n8n' | 'internal' | 'fallback';
  answerMode?: 'general' | 'grounded' | 'hybrid';
  originQuestion?: string;
  sources?: string[];
  sourceLabel?: string;
  confidenceLabel?: 'high' | 'medium' | 'low';
  fallbackUsed?: boolean;
  referenceDetails?: ChatSource[];
  fileMetadata?: TutorUiFileMetadata[];
}

export interface ContextFilter {
  subjectId?: number;
  subjectName?: string;
  chapter?: string;
  subtopic?: string;
  selectedFileIds?: string[];
}

export type TutorMode = 'explain' | 'summarize' | 'practice' | 'step_by_step';

export interface TutorContext {
  subjects: { id: number; code: string; name: string }[];
  doubtsCount: number;
  resourcesCount: number;
}

export interface TutorChatPayload {
  messages: { role: string; content: string }[];
  subjectId?: number;
  workspace?: string;
  chapterId?: string;
  subtopicId?: string;
  selectedFileIds?: string[];
  mode?: TutorMode;
}
