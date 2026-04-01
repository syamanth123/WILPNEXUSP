import { getChapters, getSubjects, getTopics } from "@/api/assessment";
import { api, getToken, toSafeArray, toSafeRecord, toSafeString } from "@/lib/api";
import type { TutorSessionMessage } from "@/services/aiTutorSessionStore";

export interface TutorSubjectOption {
  id?: number;
  label: string;
}

interface TutorContextResponse {
  subjects?: Array<{ id: number; code?: string; name: string }>;
}

export interface TutorKnowledgeBaseFile {
  id: string;
  title: string;
  fileName?: string;
  fileType?: string;
  workspace?: string;
  parseStatus?: string;
  fileSize?: number;
  createdAt?: string;
}

export interface TutorStreamPayload {
  messages: { role: "user" | "assistant"; content: string }[];
  subjectId?: number;
  chapterId?: string;
  subtopicId?: string;
  mode?: string;
  selectedFileIds?: string[];
  explicitKnowledgeBaseTrigger?: boolean;
  retrievalMode?: "general" | "knowledge-base";
  searchInFiles?: boolean;
  includeReferences?: boolean;
  preferN8n?: boolean;
  metadata?: Record<string, unknown>;
}

export interface TutorStreamMetadata {
  answerMode?: "general" | "grounded" | "hybrid";
  messageType?: "assistant_general" | "assistant_kb";
  provider?: "n8n" | "internal" | "fallback";
  sources: string[];
  suggestedNextStep?: string | null;
  canCreateDoubt?: boolean;
  noMatch?: boolean;
}

export interface TutorStreamResult {
  content: string;
  sources: string[];
  answerMode?: "general" | "grounded" | "hybrid";
  messageType?: "assistant_general" | "assistant_kb";
  provider?: "n8n" | "internal" | "fallback";
  suggestedNextStep?: string | null;
  canCreateDoubt?: boolean;
  noMatch?: boolean;
}

export interface TutorDoubtSummaryPayload {
  title: string;
  description: string;
  subject?: string;
  category?: string;
  responses?: string[];
}

export interface AskGeneralTutorResponse {
  answer: string;
  answerType: "general";
}

export interface TutorNormalizedReference {
  fileName: string;
  sectionTitle?: string;
  snippet?: string;
  score?: number;
}

export interface TutorNormalizedResponse {
  answer: string;
  source: "ai" | "knowledge_base";
  references: TutorNormalizedReference[];
  actions?: string[];
}

export interface TutorTwoStepResponse {
  general: TutorNormalizedResponse;
  knowledgeBase?: TutorNormalizedResponse;
  final: TutorNormalizedResponse;
}

export interface SearchKnowledgeBaseTutorPayload {
  query: string;
  subjectId?: number;
  chapterId?: string;
  subtopicId?: string;
  selectedFileIds?: string[];
  metadata?: Record<string, unknown>;
}

export interface SearchKnowledgeBaseTutorReference {
  fileName: string;
  sectionTitle?: string;
  snippet?: string;
  summary?: string;
  section?: string;
  page?: number;
  score?: number;
  relevance?: number;
  confidenceLabel?: "high" | "medium" | "low";
  sourceLabel?: string;
  fileType?: string;
  workspace?: string;
  kbId?: string;
  chunkIndex?: number;
}

export interface SearchKnowledgeBaseTutorFileMetadata {
  fileName: string;
  fileType?: string;
  workspace?: string;
  kbId?: string;
}

export interface SearchKnowledgeBaseTutorResponse {
  answer: string;
  answerType: "knowledge_base";
  references: SearchKnowledgeBaseTutorReference[];
  fileMetadata: SearchKnowledgeBaseTutorFileMetadata[];
}

export interface SearchKnowledgeBaseResponse {
  status: "success" | "no_match" | "unavailable";
  answer: string;
  references: SearchKnowledgeBaseTutorReference[];
  fileMetadata: SearchKnowledgeBaseTutorFileMetadata[];
  provider?: "n8n" | "internal" | "fallback";
  sourceLabel?: string;
  confidenceLabel?: "high" | "medium" | "low";
  fallbackUsed: boolean;
  message: string;
  handled: boolean;
}

export interface TutorRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  dedupeKey?: string;
  disableDedupe?: boolean;
}

export interface TutorTwoStepOptions extends TutorRequestOptions {
  includeKnowledgeBase?: boolean;
  kbOptions?: Omit<SearchKnowledgeBaseTutorPayload, "query">;
  generalTimeoutMs?: number;
  knowledgeBaseTimeoutMs?: number;
  onGeneralAnswer?: (result: TutorNormalizedResponse) => void;
}

interface TutorStreamHandlers {
  onDelta?: (content: string) => void;
  onSources?: (sources: string[]) => void;
  onAnswerMode?: (answerMode: string) => void;
  onMetadata?: (metadata: TutorStreamMetadata) => void;
}

interface SummarizeDoubtResponse {
  summary?: string;
}

export interface BackendChatSession {
  id: number;
  user_id: string;
  title: string;
  subject_id: number | null;
  subject_name: string | null;
  created_at: string;
  updated_at: string;
}

interface BackendChatMessage {
  id: number;
  sender: string;
  content: string;
  created_at: string;
}

const KB_FILES_CACHE_TTL_MS = 15_000;
const ASK_GENERAL_TIMEOUT_MS = 9000;
const SEARCH_KB_TIMEOUT_MS = 12000;
const ASK_GENERAL_FALLBACK_ANSWER =
  "I could not complete a full answer right now. Please retry in a few seconds.";

const KB_UNAVAILABLE_FALLBACK_ANSWER =
  "I could not reach the knowledge base service right now, so here is a general AI fallback answer path. Please try Search Knowledge Base again in a moment.";

const tutorRequestInFlight = new Map<string, Promise<unknown>>();

export type TutorApiErrorCode =
  | "VALIDATION_ERROR"
  | "TIMEOUT"
  | "ABORTED"
  | "NETWORK_ERROR"
  | "SERVER_ERROR"
  | "UNKNOWN_ERROR";

export class TutorApiError extends Error {
  code: TutorApiErrorCode;
  statusCode?: number;
  retriable: boolean;
  timedOut: boolean;
  aborted: boolean;
  details?: unknown;

  constructor(params: {
    message: string;
    code: TutorApiErrorCode;
    statusCode?: number;
    retriable: boolean;
    timedOut: boolean;
    aborted: boolean;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "TutorApiError";
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.retriable = params.retriable;
    this.timedOut = params.timedOut;
    this.aborted = params.aborted;
    this.details = params.details;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, Number(ms) || 0));
  });
}

function isAbortError(error: any): boolean {
  return String(error?.name || "").toLowerCase() === "aborterror"
    || /aborted|cancelled|canceled/i.test(String(error?.message || ""));
}

function normalizeTutorApiError(error: unknown): TutorApiError {
  const raw = error as any;
  const statusCode = Number(raw?.statusCode || raw?.raw?.statusCode || 0) || undefined;
  const message = String(raw?.message || "Request failed").trim() || "Request failed";
  const aborted = isAbortError(raw);
  const timedOut = /timed out|timeout/i.test(message);

  let code: TutorApiErrorCode = "UNKNOWN_ERROR";
  let retriable = false;

  if (aborted) {
    code = "ABORTED";
    retriable = false;
  } else if (timedOut) {
    code = "TIMEOUT";
    retriable = true;
  } else if (statusCode && statusCode >= 500) {
    code = "SERVER_ERROR";
    retriable = true;
  } else if (statusCode && statusCode >= 400 && statusCode < 500) {
    code = "VALIDATION_ERROR";
    retriable = false;
  } else if (/network|fetch|failed to fetch|service unavailable/i.test(message)) {
    code = "NETWORK_ERROR";
    retriable = true;
  }

  return new TutorApiError({
    message,
    code,
    statusCode,
    retriable,
    timedOut,
    aborted,
    details: raw?.details ?? raw?.raw ?? raw,
  });
}

function makeDedupeKey(scope: string, value: string, requestOptions: TutorRequestOptions): string | null {
  if (requestOptions.disableDedupe || requestOptions.signal) return null;
  const explicit = String(requestOptions.dedupeKey || "").trim();
  if (explicit) return `${scope}::${explicit}`;
  const safe = String(value || "").trim().toLowerCase();
  if (!safe) return null;
  return `${scope}::${safe}`;
}

function withDedupedInFlight<T>(key: string | null, make: () => Promise<T>): Promise<T> {
  if (!key) return make();
  const existing = tutorRequestInFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = make().finally(() => {
    if (tutorRequestInFlight.get(key) === promise) {
      tutorRequestInFlight.delete(key);
    }
  });

  tutorRequestInFlight.set(key, promise as Promise<unknown>);
  return promise;
}

function isTransientServerError(error: any): boolean {
  const statusCode = Number(error?.statusCode || error?.raw?.statusCode || 0);
  return Number.isFinite(statusCode) && statusCode >= 500;
}
const kbFilesCache = new Map<string, { expiresAt: number; data: TutorKnowledgeBaseFile[] }>();
const kbFilesInFlight = new Map<string, Promise<TutorKnowledgeBaseFile[]>>();

const uniqueByLabel = (options: TutorSubjectOption[]) => {
  const map = new Map<string, TutorSubjectOption>();
  for (const option of options) {
    const key = option.label.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, option);
      continue;
    }

    if (existing.id == null && option.id != null) {
      map.set(key, option);
    }
  }

  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
};

const normalizeSources = (input: unknown): string[] => {
  if (!Array.isArray(input)) return [];

  return Array.from(
    new Set(
      input
        .map((source) => {
          if (typeof source === "string") return source.trim();
          if (!source || typeof source !== "object") return "";

          const record = source as Record<string, unknown>;
          return String(
            record.fileName
              || record.title
              || record.name
              || record.source
              || record.id
              || "",
          ).trim();
        })
        .filter((value) => value.length > 0),
    ),
  );
};

const parseBoolean = (value: unknown): boolean | undefined => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
  }
  return undefined;
};

const normalizeSelectedFileIds = (input: unknown): string[] => {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((id) => String(id || "").trim())
        .filter((id) => id.length > 0),
    ),
  ).slice(0, 50);
};

const normalizeKnowledgeBaseReferences = (input: unknown): SearchKnowledgeBaseTutorReference[] => {
  if (!Array.isArray(input)) return [];

  const normalizeNumber = (value: unknown): number | undefined => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const rowsRaw: Array<SearchKnowledgeBaseTutorReference | null> = input
    .map((row) => {
      if (typeof row === "string") {
        const fileName = row.trim();
        if (fileName.length === 0) return null;
        const reference: SearchKnowledgeBaseTutorReference = { fileName };
        return reference;
      }

      if (!row || typeof row !== "object") return null;
      const record = row as Record<string, unknown>;
      const fileName = String(record.fileName || record.title || record.name || record.source || "").trim();
      if (!fileName) return null;

      const reference: SearchKnowledgeBaseTutorReference = {
        fileName,
        sectionTitle: String(record.sectionTitle || record.section || "").trim() || undefined,
        snippet: String(record.snippet || "").trim() || undefined,
        summary: String(record.summary || record.chunkSummary || "").trim() || undefined,
        section: String(record.section || "").trim() || undefined,
        page: normalizeNumber(record.page),
        score: normalizeNumber(record.score),
        relevance: normalizeNumber(record.relevance),
        confidenceLabel: String(record.confidenceLabel || "").trim().toLowerCase() as
          | "high"
          | "medium"
          | "low"
          | undefined,
        sourceLabel: String(record.sourceLabel || "").trim() || undefined,
        fileType: String(record.fileType || "").trim() || undefined,
        workspace: String(record.workspace || "").trim() || undefined,
        kbId: String(record.kbId || "").trim() || undefined,
        chunkIndex: normalizeNumber(record.chunkIndex),
      };

      return reference;
    });

  const rows = rowsRaw.filter((row): row is SearchKnowledgeBaseTutorReference => row !== null);

  const dedup = new Map<string, SearchKnowledgeBaseTutorReference>();
  for (const row of rows) {
    const key = `${row.fileName}::${row.section || ""}::${row.page || ""}::${row.snippet || ""}`;
    if (!dedup.has(key)) dedup.set(key, row);
  }

  return [...dedup.values()];
};

const normalizeKnowledgeBaseFileMetadata = (input: unknown): SearchKnowledgeBaseTutorFileMetadata[] => {
  if (!Array.isArray(input)) return [];

  const rowsRaw: Array<SearchKnowledgeBaseTutorFileMetadata | null> = input
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const record = row as Record<string, unknown>;
      const fileName = String(record.fileName || record.title || record.name || "").trim();
      if (!fileName) return null;

      const metadata: SearchKnowledgeBaseTutorFileMetadata = {
        fileName,
        fileType: String(record.fileType || "").trim() || undefined,
        workspace: String(record.workspace || "").trim() || undefined,
        kbId: String(record.kbId || "").trim() || undefined,
      };

      return metadata;
    });

  const rows = rowsRaw.filter((row): row is SearchKnowledgeBaseTutorFileMetadata => row !== null);

  const dedup = new Map<string, SearchKnowledgeBaseTutorFileMetadata>();
  for (const row of rows) {
    const key = `${row.fileName}::${row.kbId || ""}`;
    if (!dedup.has(key)) dedup.set(key, row);
  }

  return [...dedup.values()];
};

const normalizeKnowledgeBaseMatchesToReferences = (
  input: unknown,
): SearchKnowledgeBaseTutorReference[] => {
  if (!Array.isArray(input)) return [];

  const normalizeNumber = (value: unknown): number | undefined => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const rowsRaw: Array<SearchKnowledgeBaseTutorReference | null> = input
    .map((row) => {
      if (typeof row === "string") {
        const fileName = row.trim();
        if (!fileName) return null;
        return { fileName };
      }

      if (!row || typeof row !== "object") return null;
      const record = row as Record<string, unknown>;
      const fileName = String(
        record.title
          || record.fileName
          || record.name
          || record.source
          || "",
      ).trim();
      if (!fileName) return null;

      return {
        fileName,
        sectionTitle: String(record.sectionTitle || record.section || record.chapter || "").trim() || undefined,
        snippet: String(record.snippet || record.excerpt || record.content || "").trim() || undefined,
        summary: String(record.summary || record.chunkSummary || "").trim() || undefined,
        section: String(record.section || record.chapter || "").trim() || undefined,
        page: normalizeNumber(record.page ?? record.pageNumber),
        score: normalizeNumber(record.score),
        relevance: normalizeNumber(record.relevance ?? record.score ?? record.relevanceScore),
        confidenceLabel: String(record.confidenceLabel || "").trim().toLowerCase() as
          | "high"
          | "medium"
          | "low"
          | undefined,
        sourceLabel: String(record.sourceLabel || "").trim() || undefined,
        fileType: String(record.sourceType || record.fileType || "").trim() || undefined,
      };
    });

  const rows = rowsRaw.filter((row): row is SearchKnowledgeBaseTutorReference => row !== null);
  const dedup = new Map<string, SearchKnowledgeBaseTutorReference>();
  for (const row of rows) {
    const key = `${row.fileName}::${row.section || ""}::${row.page || ""}::${row.snippet || ""}`;
    if (!dedup.has(key)) dedup.set(key, row);
  }
  return [...dedup.values()];
};

const buildFileMetadataFromReferences = (
  references: SearchKnowledgeBaseTutorReference[],
): SearchKnowledgeBaseTutorFileMetadata[] => {
  const dedup = new Map<string, SearchKnowledgeBaseTutorFileMetadata>();
  for (const reference of references) {
    const key = `${reference.fileName}::${reference.kbId || ""}`;
    if (!dedup.has(key)) {
      dedup.set(key, {
        fileName: reference.fileName,
        fileType: reference.fileType,
        workspace: reference.workspace,
        kbId: reference.kbId,
      });
    }
  }
  return [...dedup.values()];
};

const toNormalizedReferences = (references: SearchKnowledgeBaseTutorReference[]): TutorNormalizedReference[] => {
  if (!Array.isArray(references)) return [];

  return references
    .map((reference): TutorNormalizedReference | null => {
      const fileName = String(reference?.fileName || "").trim();
      if (!fileName) return null;

      const sectionTitle = String(
        reference.sectionTitle
          || reference.section
          || "",
      ).trim() || undefined;

      const snippet = String(
        reference.snippet
          || reference.summary
          || "",
      ).trim() || undefined;

      const scoreRaw = Number(reference.score ?? reference.relevance);
      const score = Number.isFinite(scoreRaw) ? scoreRaw : undefined;

      const normalized: TutorNormalizedReference = {
        fileName,
        sectionTitle,
        snippet,
        score,
      };

      return normalized;
    })
    .filter((row): row is TutorNormalizedReference => row !== null);
};

const toGeneralNormalizedResponse = (answer: string): TutorNormalizedResponse => ({
  answer: toSafeString(answer, ASK_GENERAL_FALLBACK_ANSWER),
  source: "ai",
  references: [],
  actions: ["search_knowledge_base"],
});

const toKnowledgeBaseNormalizedResponse = (
  response: SearchKnowledgeBaseResponse,
): TutorNormalizedResponse => {
  const references = toNormalizedReferences(response.references);
  const isKnowledgeBaseSource = response.status === "success" && references.length > 0;

  return {
    answer: toSafeString(
      response.answer,
      response.status === "success"
        ? "I found supporting information in the knowledge base."
        : KB_UNAVAILABLE_FALLBACK_ANSWER,
    ),
    source: isKnowledgeBaseSource ? "knowledge_base" : "ai",
    references,
    actions: response.status === "success"
      ? ["view_sources", "post_doubt"]
      : ["retry_kb_search", "post_doubt"],
  };
};

const extractContentFromObject = (payload: Record<string, unknown>): string => {
  const choices = payload.choices as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(choices) && choices[0]) {
    const delta = choices[0].delta as Record<string, unknown> | undefined;
    const message = choices[0].message as Record<string, unknown> | undefined;
    if (typeof delta?.content === "string") return delta.content;
    if (typeof message?.content === "string") return message.content;
  }

  const direct = payload.answer || payload.content || payload.message || payload.response || payload.text;
  if (typeof direct === "string") return direct;

  const nestedData = payload.data as Record<string, unknown> | undefined;
  if (nestedData) {
    const nested = nestedData.answer || nestedData.content || nestedData.message || nestedData.text;
    if (typeof nested === "string") return nested;
  }

  return "";
};

export const loadTutorSubjectOptions = async (): Promise<TutorSubjectOption[]> => {
  const [contextResult, assessmentResult] = await Promise.allSettled([
    api<TutorContextResponse>("/ai/tutor-context"),
    getSubjects(),
  ]);

  const contextOptions: TutorSubjectOption[] =
    contextResult.status === "fulfilled"
      ? (contextResult.value.subjects || [])
          .filter((subject) => Boolean(subject?.name))
          .map((subject) => ({ id: Number(subject.id), label: String(subject.name).trim() }))
      : [];

  const assessmentOptions: TutorSubjectOption[] =
    assessmentResult.status === "fulfilled"
      ? assessmentResult.value
          .filter((subject) => Boolean(subject?.workspace))
          .map((subject) => ({ label: String(subject.workspace).trim() }))
      : [];

  return uniqueByLabel([...contextOptions, ...assessmentOptions]).filter((option) => option.label.length > 0);
};

export const loadChapterOptions = async (subject: string): Promise<string[]> => {
  if (!subject.trim()) {
    return [];
  }
  return getChapters(subject.trim());
};

export const loadTopicOptions = async (subject: string, chapter: string): Promise<string[]> => {
  if (!subject.trim() || !chapter.trim()) {
    return [];
  }
  return getTopics(subject.trim(), chapter.trim());
};

export const listKnowledgeBaseFiles = async (workspace?: string): Promise<TutorKnowledgeBaseFile[]> => {
  const normalizedWorkspace = String(workspace || "").trim().toLowerCase();
  const cacheKey = normalizedWorkspace || "__all__";
  const now = Date.now();

  const cached = kbFilesCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const inFlight = kbFilesInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const query = normalizedWorkspace ? `?workspace=${encodeURIComponent(normalizedWorkspace)}` : "";

  const request = (async () => {
    try {
      let raw: unknown;
      try {
        raw = await api<unknown>(`/knowledge-base${query}`);
      } catch (firstError: any) {
        if (!isTransientServerError(firstError)) {
          throw firstError;
        }

        // Retry once for transient 5xx failures.
        await delay(350);
        raw = await api<unknown>(`/knowledge-base${query}`);
      }
      const rows = toSafeArray<Record<string, unknown>>(raw);
      if (rows.length === 0) return [];

      const parsed = rows
        .map((row) => ({
          id: toSafeString(row?.id),
          title: toSafeString(row?.title || row?.file_name, "Untitled file"),
          fileName: toSafeString(row?.file_name) || undefined,
          fileType: toSafeString(row?.file_type) || undefined,
          workspace: toSafeString(row?.workspace) || undefined,
          parseStatus: toSafeString(row?.parse_status) || undefined,
          fileSize: Number.isFinite(Number(row?.file_size)) ? Number(row.file_size) : undefined,
          createdAt: toSafeString(row?.created_at) || undefined,
        }))
        .filter((row) => row.id.length > 0);

      kbFilesCache.set(cacheKey, {
        expiresAt: Date.now() + KB_FILES_CACHE_TTL_MS,
        data: parsed,
      });

      return parsed;
    } catch {
      return [];
    } finally {
      kbFilesInFlight.delete(cacheKey);
    }
  })();

  kbFilesInFlight.set(cacheKey, request);
  return request;
};

export const streamTutorChat = async (
  payload: TutorStreamPayload,
  handlers: TutorStreamHandlers = {},
): Promise<TutorStreamResult> => {
  const safeMessages = Array.isArray(payload.messages) ? payload.messages.slice(-30) : [];
  if (safeMessages.length === 0) {
    throw new Error("At least one message is required");
  }

  const lastUserMessage = [...safeMessages]
    .reverse()
    .find((message) => String(message?.role || "").toLowerCase() === "user");
  const lastUserQuery = String(lastUserMessage?.content || "").trim();
  if (!lastUserQuery) {
    throw new Error("A user question is required");
  }
  if (lastUserQuery.length > 4000) {
    throw new Error("Question is too long (max 4000 characters)");
  }

  const safeSelectedFileIds = normalizeSelectedFileIds(payload.selectedFileIds);

  // Strict contract: KB retrieval must be explicit from user actions only.
  // Payload flags like retrievalMode/searchInFiles are ignored for endpoint routing.
  const requestedKbViaPayload =
    payload.retrievalMode === "knowledge-base"
    || payload.searchInFiles === true
    || payload.includeReferences === true;
  const useKnowledgeBaseRoute = payload.explicitKnowledgeBaseTrigger === true;
  if (requestedKbViaPayload && !useKnowledgeBaseRoute) {
    console.warn("[aiTutorApi] Ignoring implicit KB flags; defaulting to general answer route", {
      retrievalMode: payload.retrievalMode,
      searchInFiles: payload.searchInFiles,
      includeReferences: payload.includeReferences,
    });
  }

  const token = getToken();
  const endpoint = useKnowledgeBaseRoute ? "/api/ai/tutor-kb-search" : "/api/ai/tutor-chat";

  const {
    explicitKnowledgeBaseTrigger: _ignoredExplicitKbTrigger,
    retrievalMode: _ignoredRetrievalMode,
    searchInFiles: _ignoredSearchInFiles,
    includeReferences: _ignoredIncludeReferences,
    ...restPayload
  } = payload;

  const requestPayload: TutorStreamPayload = {
    ...restPayload,
    messages: safeMessages,
    selectedFileIds: safeSelectedFileIds.length > 0 ? safeSelectedFileIds : undefined,
    retrievalMode: useKnowledgeBaseRoute ? "knowledge-base" : "general",
    searchInFiles: useKnowledgeBaseRoute,
    includeReferences: useKnowledgeBaseRoute,
  };

  const startedAt = Date.now();
  console.info("[aiTutorApi] streamTutorChat request", {
    endpoint,
    messageCount: safeMessages.length,
    selectedFileCount: safeSelectedFileIds.length,
  });

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(requestPayload),
  });

  if (!response.ok) {
    throw new Error(`Failed to send message to AI Tutor (${response.status})`);
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  const baseMetadata: TutorStreamMetadata = {
    sources: [],
  };

  const publishMetadata = (patch: Partial<TutorStreamMetadata>) => {
    const merged: TutorStreamMetadata = {
      ...baseMetadata,
      ...patch,
      sources: patch.sources ? normalizeSources(patch.sources) : baseMetadata.sources,
    };

    baseMetadata.answerMode = merged.answerMode;
    baseMetadata.messageType = merged.messageType;
    baseMetadata.provider = merged.provider;
    baseMetadata.sources = merged.sources;
    baseMetadata.suggestedNextStep = merged.suggestedNextStep;
    baseMetadata.canCreateDoubt = merged.canCreateDoubt;
    baseMetadata.noMatch = merged.noMatch;

    if (merged.sources.length > 0) handlers.onSources?.(merged.sources);
    if (merged.answerMode) handlers.onAnswerMode?.(merged.answerMode);
    handlers.onMetadata?.(merged);
  };

  if (contentType.includes("text/plain")) {
    const text = (await response.text()).trim();
    const content = text || "I could not generate a response right now.";
    handlers.onDelta?.(content);

    console.info("[aiTutorApi] streamTutorChat completed", {
      endpoint,
      durationMs: Date.now() - startedAt,
      contentLength: content.length,
      mode: "text",
    });

    return {
      content,
      sources: [],
      answerMode: "general",
      messageType: "assistant_general",
      provider: "fallback",
      suggestedNextStep: "search_knowledge_base",
      canCreateDoubt: true,
      noMatch: false,
    };
  }

  if (contentType.includes("application/json")) {
    const payloadJson = await response.json();
    const content = extractContentFromObject(payloadJson) || "I could not generate a response right now.";
    const sources = normalizeSources(payloadJson.sources || payloadJson.references || payloadJson?.data?.sources);

    publishMetadata({
      answerMode: (payloadJson.answerMode || payloadJson.mode || payloadJson?.data?.answerMode) as
        | "general"
        | "grounded"
        | "hybrid"
        | undefined,
      messageType: (payloadJson.messageType || payloadJson?.data?.messageType) as
        | "assistant_general"
        | "assistant_kb"
        | undefined,
      provider: (payloadJson.provider || payloadJson?.data?.provider) as "n8n" | "internal" | "fallback" | undefined,
      sources,
      suggestedNextStep: (payloadJson.suggestedNextStep || payloadJson?.data?.suggestedNextStep) as string | null | undefined,
      canCreateDoubt: parseBoolean(payloadJson.canCreateDoubt ?? payloadJson?.data?.canCreateDoubt),
      noMatch: parseBoolean(payloadJson.noMatch ?? payloadJson?.data?.noMatch),
    });

    handlers.onDelta?.(content);

    console.info("[aiTutorApi] streamTutorChat completed", {
      endpoint,
      durationMs: Date.now() - startedAt,
      contentLength: content.length,
      mode: "json",
      sourceCount: sources.length,
      answerMode: baseMetadata.answerMode,
    });

    return {
      content,
      sources,
      answerMode: baseMetadata.answerMode,
      messageType: baseMetadata.messageType,
      provider: baseMetadata.provider,
      suggestedNextStep: baseMetadata.suggestedNextStep,
      canCreateDoubt: baseMetadata.canCreateDoubt,
      noMatch: baseMetadata.noMatch,
    };
  }

  if (!response.body) {
    throw new Error("AI Tutor response body is not available");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let fullContent = "";

  const processPayloadText = (text: string): boolean => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    if (trimmed === "[DONE]") return true;

    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;

      if (parsed.error) {
        throw new Error(String(parsed.error));
      }

      const metadataPatch: Partial<TutorStreamMetadata> = {};
      let hasMetadata = false;

      if ("answerMode" in parsed || "mode" in parsed) {
        metadataPatch.answerMode = String(parsed.answerMode || parsed.mode || "").trim() as
          | "general"
          | "grounded"
          | "hybrid";
        hasMetadata = true;
      }

      if ("messageType" in parsed || "message_type" in parsed) {
        metadataPatch.messageType = String(parsed.messageType || parsed.message_type || "").trim() as
          | "assistant_general"
          | "assistant_kb";
        hasMetadata = true;
      }

      if ("provider" in parsed) {
        metadataPatch.provider = String(parsed.provider || "").trim() as "n8n" | "internal" | "fallback";
        hasMetadata = true;
      }

      if ("sources" in parsed || "references" in parsed) {
        metadataPatch.sources = normalizeSources(parsed.sources || parsed.references);
        hasMetadata = true;
      }

      if ("suggestedNextStep" in parsed) {
        metadataPatch.suggestedNextStep = (parsed.suggestedNextStep as string | null | undefined) ?? null;
        hasMetadata = true;
      }

      if ("canCreateDoubt" in parsed) {
        metadataPatch.canCreateDoubt = Boolean(parsed.canCreateDoubt);
        hasMetadata = true;
      }

      if ("noMatch" in parsed || "no_match" in parsed) {
        metadataPatch.noMatch = Boolean(parsed.noMatch || parsed.no_match);
        hasMetadata = true;
      }

      if (hasMetadata) publishMetadata(metadataPatch);

      const delta = extractContentFromObject(parsed);
      if (delta) {
        fullContent += delta;
        handlers.onDelta?.(fullContent);
      }

      return false;
    } catch (error: unknown) {
      const textValue = trimmed;
      if (!textValue.startsWith("{") && !textValue.startsWith("[")) {
        fullContent += textValue;
        handlers.onDelta?.(fullContent);
      }
      return false;
    }
  };

  const processSseBlock = (block: string): boolean => {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (!lines.length) return false;

    const payloadLines = lines
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());

    if (payloadLines.length === 0) {
      return processPayloadText(lines.join("\n"));
    }

    return processPayloadText(payloadLines.join("\n"));
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    while (true) {
      const delimiter = buffer.match(/\r?\n\r?\n/);
      if (!delimiter || delimiter.index === undefined) break;

      const split = delimiter.index;
      const block = buffer.slice(0, split);
      buffer = buffer.slice(split + delimiter[0].length);

      const shouldStop = processSseBlock(block);
      if (shouldStop) {
        const safeContent = fullContent.trim()
          || (baseMetadata.noMatch
            ? "I could not find reliable file support for this question in the knowledge base."
            : "I could not generate a response right now.");

        if (!fullContent.trim()) handlers.onDelta?.(safeContent);

        return {
          content: safeContent,
          sources: baseMetadata.sources,
          answerMode: baseMetadata.answerMode,
          messageType: baseMetadata.messageType,
          provider: baseMetadata.provider,
          suggestedNextStep: baseMetadata.suggestedNextStep,
          canCreateDoubt: baseMetadata.canCreateDoubt,
          noMatch: baseMetadata.noMatch,
        };
      }
    }
  }

  if (buffer.trim()) {
    processSseBlock(buffer.trim());
  }

  const safeContent = fullContent.trim()
    || (baseMetadata.noMatch
      ? "I could not find reliable file support for this question in the knowledge base."
      : "I could not generate a response right now.");

  if (!fullContent.trim()) handlers.onDelta?.(safeContent);

  console.info("[aiTutorApi] streamTutorChat completed", {
    endpoint,
    durationMs: Date.now() - startedAt,
    contentLength: safeContent.length,
    mode: "sse",
    sourceCount: baseMetadata.sources.length,
    answerMode: baseMetadata.answerMode,
  });

  return {
    content: safeContent,
    sources: baseMetadata.sources,
    answerMode: baseMetadata.answerMode,
    messageType: baseMetadata.messageType,
    provider: baseMetadata.provider,
    suggestedNextStep: baseMetadata.suggestedNextStep,
    canCreateDoubt: baseMetadata.canCreateDoubt,
    noMatch: baseMetadata.noMatch,
  };
};

export const askGeneralTutor = async (
  query: string,
  requestOptions: TutorRequestOptions = {},
): Promise<AskGeneralTutorResponse> => {
  const normalized = await askTutorGeneral(query, requestOptions);
  return {
    answer: normalized.answer,
    answerType: "general",
  };
};

export const askTutorGeneral = async (
  query: string,
  requestOptions: TutorRequestOptions = {},
): Promise<TutorNormalizedResponse> => {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    throw new TutorApiError({
      message: "Question is required",
      code: "VALIDATION_ERROR",
      retriable: false,
      timedOut: false,
      aborted: false,
    });
  }
  if (cleanQuery.length < 2) {
    throw new TutorApiError({
      message: "Question is too short (minimum 2 characters)",
      code: "VALIDATION_ERROR",
      retriable: false,
      timedOut: false,
      aborted: false,
    });
  }
  if (cleanQuery.length > 4000) {
    throw new TutorApiError({
      message: "Question is too long (max 4000 characters)",
      code: "VALIDATION_ERROR",
      retriable: false,
      timedOut: false,
      aborted: false,
    });
  }

  const startedAt = Date.now();
  const dedupeKey = makeDedupeKey("ask-general", cleanQuery, requestOptions);

  return withDedupedInFlight(dedupeKey, async () => {
    let lastError: TutorApiError | null = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await api<Partial<AskGeneralTutorResponse>>("/ai-tutor/ask-general", {
          method: "POST",
          body: JSON.stringify({ query: cleanQuery }),
          signal: requestOptions.signal,
          timeoutMs: Number(requestOptions.timeoutMs || ASK_GENERAL_TIMEOUT_MS),
        });

        const normalized = toGeneralNormalizedResponse(toSafeString(response?.answer, ASK_GENERAL_FALLBACK_ANSWER));

        console.info("[aiTutorApi] askTutorGeneral completed", {
          durationMs: Date.now() - startedAt,
          queryLength: cleanQuery.length,
          attempt: attempt + 1,
          deduped: Boolean(dedupeKey),
        });

        return normalized;
      } catch (error: unknown) {
        const normalizedError = normalizeTutorApiError(error);
        if (normalizedError.aborted) {
          throw normalizedError;
        }

        lastError = normalizedError;
        if (!normalizedError.retriable || attempt >= 1) {
          break;
        }
        await delay(350);
      }
    }

    if (lastError) {
      console.warn("[aiTutorApi] askTutorGeneral graceful fallback", {
        durationMs: Date.now() - startedAt,
        queryLength: cleanQuery.length,
        code: lastError.code,
        statusCode: lastError.statusCode,
      });
    }

    return toGeneralNormalizedResponse(ASK_GENERAL_FALLBACK_ANSWER);
  });
};

export const searchKnowledgeBaseTutor = async (
  payload: SearchKnowledgeBaseTutorPayload,
): Promise<SearchKnowledgeBaseTutorResponse> => {
  const normalized = await searchKnowledgeBase(payload.query, {
    subjectId: payload.subjectId,
    chapterId: payload.chapterId,
    subtopicId: payload.subtopicId,
    selectedFileIds: payload.selectedFileIds,
    metadata: payload.metadata,
  });

  return {
    answer: normalized.answer,
    answerType: "knowledge_base",
    references: normalized.references,
    fileMetadata: normalized.fileMetadata,
  };
};

export const searchKnowledgeBase = async (
  question: string,
  options: Omit<SearchKnowledgeBaseTutorPayload, "query"> = {},
  requestOptions: TutorRequestOptions = {},
): Promise<SearchKnowledgeBaseResponse> => {
  const query = String(question || "").trim();
  if (!query) {
    throw new Error("Question is required");
  }
  if (query.length < 2) {
    throw new Error("Question is too short (minimum 2 characters)");
  }
  if (query.length > 4000) {
    throw new Error("Question is too long (max 4000 characters)");
  }

  const safeSelectedFileIds = normalizeSelectedFileIds(options.selectedFileIds);
  const startedAt = Date.now();
  const dedupeFingerprint = JSON.stringify({
    q: query.toLowerCase(),
    s: safeSelectedFileIds,
    subjectId: options.subjectId,
    chapterId: options.chapterId,
    subtopicId: options.subtopicId,
  });
  const dedupeKey = makeDedupeKey("search-kb", dedupeFingerprint, requestOptions);

  return withDedupedInFlight(dedupeKey, async () => {
    console.info("[aiTutorApi] KB request triggered", {
      queryLength: query.length,
      selectedFileCount: safeSelectedFileIds.length,
      deduped: Boolean(dedupeKey),
    });

    try {
      const responseRaw = await api<unknown>("/ai-tutor/search-kb", {
        method: "POST",
        body: JSON.stringify({
          query,
          subjectId: options.subjectId,
          chapterId: options.chapterId,
          subtopicId: options.subtopicId,
          selectedFileIds: safeSelectedFileIds.length > 0 ? safeSelectedFileIds : undefined,
          metadata: options.metadata,
        }),
        signal: requestOptions.signal,
        timeoutMs: Number(requestOptions.timeoutMs || SEARCH_KB_TIMEOUT_MS),
      });

      const response = toSafeRecord(responseRaw);
      const data = response?.data && typeof response.data === "object"
        ? (response.data as Record<string, unknown>)
        : undefined;

      const referencesLegacy = normalizeKnowledgeBaseReferences(response?.references);
      const referencesFromMatches = normalizeKnowledgeBaseMatchesToReferences(
        response?.matches
          || response?.sources
          || data?.matches
          || data?.sources
          || data?.references,
      );
      const references = referencesLegacy.length > 0 ? referencesLegacy : referencesFromMatches;

      const fileMetadataLegacy = normalizeKnowledgeBaseFileMetadata(response?.fileMetadata);
      const fileMetadata = fileMetadataLegacy.length > 0
        ? fileMetadataLegacy
        : buildFileMetadataFromReferences(references);

      const successFlag = parseBoolean(response?.success ?? data?.success);
      const message = String(response?.message || data?.message || "").trim();
      const answer = String(response?.answer || data?.answer || "").trim();
      const provider = String(response?.provider || data?.provider || "").trim() as
        | "n8n"
        | "internal"
        | "fallback"
        | "";
      const sourceLabel = String(response?.sourceLabel || data?.sourceLabel || "").trim() || undefined;
      const confidenceLabel = String(response?.confidenceLabel || data?.confidenceLabel || "").trim().toLowerCase() as
        | "high"
        | "medium"
        | "low"
        | "";
      const messageLower = message.toLowerCase();

      const unavailable =
        successFlag === false
        && /unavailable|timeout|failed|error|down/.test(messageLower);
      const noMatch =
        successFlag === false
        && !unavailable;

      const isSuccess = successFlag === true || (answer.length > 0 && !unavailable);

      const status: "success" | "no_match" | "unavailable" = isSuccess
        ? "success"
        : unavailable
          ? "unavailable"
          : noMatch
            ? "no_match"
            : "no_match";

      const finalMessage = status === "success"
        ? (message || "Knowledge base result found")
        : status === "unavailable"
          ? (message || "Knowledge base is currently unavailable.")
          : (message || "No relevant knowledge base content found.");

      const finalAnswer = answer
        || (status === "unavailable"
          ? "Knowledge base is currently unavailable."
          : status === "no_match"
            ? "No relevant knowledge base content found."
            : "");

      console.info("[aiTutorApi] KB response received", {
        durationMs: Date.now() - startedAt,
        queryLength: query.length,
        selectedFileCount: safeSelectedFileIds.length,
        referenceCount: references.length,
        status,
        handled: status !== "success",
      });

      return {
        status,
        answer: finalAnswer,
        references,
        fileMetadata,
        provider: provider || undefined,
        sourceLabel,
        confidenceLabel: confidenceLabel || undefined,
        fallbackUsed: status !== "success",
        message: finalMessage,
        handled: status !== "success",
      };
    } catch (error: unknown) {
      const normalizedError = normalizeTutorApiError(error);
      if (normalizedError.aborted) {
        throw normalizedError;
      }

      if (!normalizedError.retriable && normalizedError.code !== "SERVER_ERROR") {
        throw normalizedError;
      }

      console.warn("[aiTutorApi] KB error handled", {
        durationMs: Date.now() - startedAt,
        queryLength: query.length,
        selectedFileCount: safeSelectedFileIds.length,
        error: normalizedError.message,
        code: normalizedError.code,
      });

      console.info("[aiTutorApi] KB response received", {
        durationMs: Date.now() - startedAt,
        queryLength: query.length,
        selectedFileCount: safeSelectedFileIds.length,
        referenceCount: 0,
        status: "unavailable",
        handled: true,
      });

      // Keep UI stable by returning a safe handled response for backend/webhook failures.
      return {
        status: "unavailable",
        answer: KB_UNAVAILABLE_FALLBACK_ANSWER,
        references: [],
        fileMetadata: [],
        provider: "fallback",
        sourceLabel: "general-fallback",
        confidenceLabel: "low",
        fallbackUsed: true,
        message: "Knowledge base is currently unavailable.",
        handled: true,
      };
    }
  });
};

export const askTutorKnowledgeBase = async (
  question: string,
  options: Omit<SearchKnowledgeBaseTutorPayload, "query"> = {},
  requestOptions: TutorRequestOptions = {},
): Promise<TutorNormalizedResponse> => {
  const response = await searchKnowledgeBase(question, options, requestOptions);
  return toKnowledgeBaseNormalizedResponse(response);
};

export const askTutorTwoStep = async (
  query: string,
  options: TutorTwoStepOptions = {},
): Promise<TutorTwoStepResponse> => {
  const general = await askTutorGeneral(query, {
    ...options,
    timeoutMs: Number(options.generalTimeoutMs || options.timeoutMs || ASK_GENERAL_TIMEOUT_MS),
  });

  options.onGeneralAnswer?.(general);

  if (!options.includeKnowledgeBase) {
    return {
      general,
      final: general,
    };
  }

  const knowledgeBase = await askTutorKnowledgeBase(
    query,
    options.kbOptions || {},
    {
      ...options,
      timeoutMs: Number(options.knowledgeBaseTimeoutMs || options.timeoutMs || SEARCH_KB_TIMEOUT_MS),
    },
  );

  return {
    general,
    knowledgeBase,
    final: knowledgeBase.source === "knowledge_base" ? knowledgeBase : general,
  };
};

export const listBackendChatSessions = async (userId: string): Promise<BackendChatSession[]> => {
  if (!userId) {
    return [];
  }

  try {
    const sessions = await api<unknown>(`/ai/chat-sessions?userId=${encodeURIComponent(userId)}`);
    return toSafeArray<BackendChatSession>(sessions);
  } catch {
    return [];
  }
};

export const getBackendChatMessages = async (sessionId: number): Promise<TutorSessionMessage[]> => {
  if (!Number.isFinite(sessionId)) {
    return [];
  }

  try {
    const messages = await api<unknown>(`/ai/chat-sessions/${encodeURIComponent(String(sessionId))}/messages`);
    const safeMessages = toSafeArray<BackendChatMessage>(messages);
    if (safeMessages.length === 0) {
      return [];
    }

    return safeMessages
      .map((message) => {
        const sender: "user" | "assistant" =
          String(message.sender).toLowerCase() === "user" ? "user" : "assistant";
        return {
          id: `backend-msg-${message.id}`,
          sender,
          content: String(message.content || ""),
          createdAt: message.created_at || new Date().toISOString(),
        };
      })
      .filter((message) => message.content.trim().length > 0);
  } catch {
    return [];
  }
};

export const createBackendChatSession = async (payload: {
  userId: string;
  title: string;
  subjectId?: number;
  subjectName?: string;
  messages: TutorSessionMessage[];
}): Promise<BackendChatSession | null> => {
  try {
    const session = await api<unknown>("/ai/chat-sessions", {
      method: "POST",
      body: JSON.stringify({
        userId: payload.userId,
        title: payload.title,
        subjectId: payload.subjectId,
        subjectName: payload.subjectName,
        messages: payload.messages.map((message) => ({
          sender: message.sender,
          content: message.content,
        })),
      }),
    });

    const safeSession = toSafeRecord(session);
    if (!safeSession.id) {
      return null;
    }

    return safeSession as unknown as BackendChatSession;
  } catch {
    return null;
  }
};

export const deleteBackendChatSession = async (sessionId: number): Promise<boolean> => {
  if (!Number.isFinite(sessionId)) {
    return false;
  }

  try {
    await api<{ ok: boolean }>(`/ai/chat-sessions/${encodeURIComponent(String(sessionId))}`, {
      method: "DELETE",
    });
    return true;
  } catch {
    return false;
  }
};

export const summarizeTutorDoubtDraft = async (
  payload: TutorDoubtSummaryPayload,
): Promise<string | null> => {
  const title = String(payload.title || "").trim();
  const description = String(payload.description || "").trim();

  if (!title || !description) return null;

  try {
    const result = await api<unknown>("/ai/summarize-doubt", {
      method: "POST",
      body: JSON.stringify({
        title,
        description,
        subject: payload.subject,
        category: payload.category,
        responses: Array.isArray(payload.responses) ? payload.responses : [],
      }),
    });

    const safeResult = toSafeRecord(result);
    const summary = toSafeString(safeResult.summary);
    if (!summary || /^ai\s+error\s*:/i.test(summary)) {
      return null;
    }

    return summary;
  } catch {
    return null;
  }
};
