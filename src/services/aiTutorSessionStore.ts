export type EntryMode = "select" | "manual";

export interface SelectableFieldState {
  mode: EntryMode;
  selected: string;
  manual: string;
}

export interface SubjectFieldState extends SelectableFieldState {
  selectedId?: number;
}

export interface AcademicContextState {
  subject: SubjectFieldState;
  chapter: SelectableFieldState;
  topic: SelectableFieldState;
}

export interface TutorSessionMessage {
  id: string;
  sender: "user" | "assistant";
  content: string;
  createdAt: string;
  isError?: boolean;
  sources?: string[];
}

export interface TutorChatSession {
  id: string;
  title: string;
  subject: string;
  chapter: string;
  topic: string;
  createdAt: string;
  updatedAt: string;
  messages: TutorSessionMessage[];
  mode?: string;
  metadata?: Record<string, unknown>;
  academicContext: AcademicContextState;
  backendSessionId?: number;
}

export interface TutorSessionState {
  activeSessionId: string | null;
  sessions: TutorChatSession[];
  draftContext: AcademicContextState;
}

const STORAGE_PREFIX = "ai-tutor-state-v2";

const nowIso = () => new Date().toISOString();

const normalizeText = (value: string | undefined | null) => String(value || "").trim();

export const getDefaultAcademicContext = (): AcademicContextState => ({
  subject: {
    mode: "select",
    selected: "",
    selectedId: undefined,
    manual: "",
  },
  chapter: {
    mode: "select",
    selected: "",
    manual: "",
  },
  topic: {
    mode: "select",
    selected: "",
    manual: "",
  },
});

export const resolveAcademicContext = (context: AcademicContextState) => {
  const subject =
    context.subject.mode === "manual"
      ? normalizeText(context.subject.manual)
      : normalizeText(context.subject.selected);
  const chapter =
    context.chapter.mode === "manual"
      ? normalizeText(context.chapter.manual)
      : normalizeText(context.chapter.selected);
  const topic =
    context.topic.mode === "manual"
      ? normalizeText(context.topic.manual)
      : normalizeText(context.topic.selected);

  return { subject, chapter, topic };
};

const buildContextSummaryTitle = (context: AcademicContextState) => {
  const resolved = resolveAcademicContext(context);
  const parts = [resolved.subject, resolved.chapter, resolved.topic].filter(Boolean);
  if (!parts.length) {
    return "New Chat";
  }
  return parts.join(" / ");
};

export const deriveSessionTitle = (
  messages: TutorSessionMessage[],
  fallbackContext?: AcademicContextState,
) => {
  const firstUserMessage = messages.find((message) => message.sender === "user" && normalizeText(message.content));
  if (firstUserMessage) {
    const trimmed = normalizeText(firstUserMessage.content).replace(/\s+/g, " ");
    return trimmed.length > 64 ? `${trimmed.slice(0, 64)}...` : trimmed;
  }

  if (fallbackContext) {
    return buildContextSummaryTitle(fallbackContext);
  }

  return "New Chat";
};

const sanitizeSession = (raw: Partial<TutorChatSession>): TutorChatSession => {
  const context: AcademicContextState = {
    subject: {
      mode: raw.academicContext?.subject?.mode === "manual" ? "manual" : "select",
      selected: normalizeText(raw.academicContext?.subject?.selected),
      selectedId:
        typeof raw.academicContext?.subject?.selectedId === "number"
          ? raw.academicContext.subject.selectedId
          : undefined,
      manual: normalizeText(raw.academicContext?.subject?.manual),
    },
    chapter: {
      mode: raw.academicContext?.chapter?.mode === "manual" ? "manual" : "select",
      selected: normalizeText(raw.academicContext?.chapter?.selected),
      manual: normalizeText(raw.academicContext?.chapter?.manual),
    },
    topic: {
      mode: raw.academicContext?.topic?.mode === "manual" ? "manual" : "select",
      selected: normalizeText(raw.academicContext?.topic?.selected),
      manual: normalizeText(raw.academicContext?.topic?.manual),
    },
  };

  const resolved = resolveAcademicContext(context);
  const createdAt = normalizeText(raw.createdAt) || nowIso();
  const updatedAt = normalizeText(raw.updatedAt) || createdAt;

  const messages = Array.isArray(raw.messages)
    ? raw.messages
        .map((message) => {
          const sender: "user" | "assistant" = message?.sender === "assistant" ? "assistant" : "user";
          return {
            id: normalizeText(message?.id) || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            sender,
            content: normalizeText(message?.content),
            createdAt: normalizeText(message?.createdAt) || nowIso(),
            isError: Boolean(message?.isError),
            sources: Array.isArray(message?.sources)
              ? message.sources.map((source) => normalizeText(source)).filter(Boolean)
              : undefined,
          };
        })
        .filter((message) => message.content.length > 0 || message.isError)
    : [];

  return {
    id: normalizeText(raw.id) || `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: normalizeText(raw.title) || deriveSessionTitle(messages, context),
    subject: normalizeText(raw.subject) || resolved.subject,
    chapter: normalizeText(raw.chapter) || resolved.chapter,
    topic: normalizeText(raw.topic) || resolved.topic,
    createdAt,
    updatedAt,
    messages,
    mode: normalizeText(raw.mode) || undefined,
    metadata: raw.metadata && typeof raw.metadata === "object" ? raw.metadata : undefined,
    academicContext: context,
    backendSessionId: typeof raw.backendSessionId === "number" ? raw.backendSessionId : undefined,
  };
};

const getStorageKey = (userId: string) => `${STORAGE_PREFIX}:${normalizeText(userId) || "anonymous"}`;

export const loadTutorSessionState = (userId: string): TutorSessionState => {
  const fallback: TutorSessionState = {
    activeSessionId: null,
    sessions: [],
    draftContext: getDefaultAcademicContext(),
  };

  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<TutorSessionState>;

    const sessions = Array.isArray(parsed.sessions)
      ? parsed.sessions.map((session) => sanitizeSession(session))
      : [];

    const draftContext: AcademicContextState = {
      subject: {
        mode: parsed.draftContext?.subject?.mode === "manual" ? "manual" : "select",
        selected: normalizeText(parsed.draftContext?.subject?.selected),
        selectedId:
          typeof parsed.draftContext?.subject?.selectedId === "number"
            ? parsed.draftContext.subject.selectedId
            : undefined,
        manual: normalizeText(parsed.draftContext?.subject?.manual),
      },
      chapter: {
        mode: parsed.draftContext?.chapter?.mode === "manual" ? "manual" : "select",
        selected: normalizeText(parsed.draftContext?.chapter?.selected),
        manual: normalizeText(parsed.draftContext?.chapter?.manual),
      },
      topic: {
        mode: parsed.draftContext?.topic?.mode === "manual" ? "manual" : "select",
        selected: normalizeText(parsed.draftContext?.topic?.selected),
        manual: normalizeText(parsed.draftContext?.topic?.manual),
      },
    };

    const activeSessionId = normalizeText(parsed.activeSessionId || "") || null;
    const hasActiveSession = activeSessionId
      ? sessions.some((session) => session.id === activeSessionId)
      : false;

    return {
      activeSessionId: hasActiveSession ? activeSessionId : sessions[0]?.id || null,
      sessions: sortSessionsByUpdated(sessions),
      draftContext,
    };
  } catch {
    return fallback;
  }
};

export const saveTutorSessionState = (userId: string, state: TutorSessionState) => {
  localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
};

export const buildSessionFromContext = (context: AcademicContextState): TutorChatSession => {
  const timestamp = nowIso();
  const resolved = resolveAcademicContext(context);

  return {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: buildContextSummaryTitle(context),
    subject: resolved.subject,
    chapter: resolved.chapter,
    topic: resolved.topic,
    createdAt: timestamp,
    updatedAt: timestamp,
    messages: [],
    academicContext: context,
  };
};

export const withResolvedSessionFields = (session: TutorChatSession): TutorChatSession => {
  const resolved = resolveAcademicContext(session.academicContext);
  return {
    ...session,
    title: deriveSessionTitle(session.messages, session.academicContext),
    subject: resolved.subject,
    chapter: resolved.chapter,
    topic: resolved.topic,
  };
};

export const sortSessionsByUpdated = (sessions: TutorChatSession[]) =>
  [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
