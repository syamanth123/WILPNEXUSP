import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export type N8nTutorAnswerMode = 'general' | 'grounded' | 'hybrid';

export type N8nFlowName =
  | 'general-answer'
  | 'knowledge-base-grounded-answer'
  | 'doubt-helper'
  | 'faculty-quiz-generation';

export interface N8nFlowResult<T> {
  ok: boolean;
  flow: N8nFlowName;
  provider: 'n8n' | 'fallback';
  data: T | null;
  raw?: any;
  error?: string;
}

export interface N8nTutorResult {
  ok: boolean;
  content: string;
  answerMode: N8nTutorAnswerMode;
  sources: string[];
  noMatch: boolean;
  raw?: any;
  error?: string;
}

export interface N8nDoubtHelperResult {
  summary: string;
  title?: string;
  keyPoints?: string[];
}

export interface N8nFacultyQuizResult {
  questions: any[];
  sources: string[];
  noMatch: boolean;
}

export interface N8nTutorKnowledgeBaseMatch {
  title: string;
  snippet?: string;
  page?: number | string;
  sourceType?: string;
}

export interface N8nTutorKnowledgeBaseResult {
  success: boolean;
  answer: string;
  matches: N8nTutorKnowledgeBaseMatch[];
  message: string;
  raw?: any;
}

export interface N8nKbIngestionTriggerResult {
  accepted: boolean;
  queued: boolean;
  provider: 'n8n' | 'fallback';
  message: string;
  raw?: any;
}

export interface N8nKbRetrievalWorkflowResult {
  success: boolean;
  answer: string;
  matches: N8nTutorKnowledgeBaseMatch[];
  message: string;
  provider: 'n8n' | 'fallback';
  raw?: any;
}

type RetrievedChunkPayload = {
  id?: string;
  kbId?: string;
  fileName?: string;
  title?: string;
  content?: string;
  chunkIndex?: number;
  relevanceScore?: number;
  relevanceStatus?: string;
  metadata?: any;
};

@Injectable()
export class N8nService {
  private readonly logger = new Logger(N8nService.name);
  private readonly tutorKbTimeoutMs = 8000;
  private readonly defaultTimeoutMs: number;
  private readonly defaultRetries: number;
  private readonly ingestionTimeoutMs: number;
  private readonly ingestionRetries: number;
  private readonly kbSearchTimeoutMs: number;
  private readonly kbSearchRetries: number;
  private readonly retryBackoffMs: number;

  constructor(private readonly httpService: HttpService) {
    this.defaultTimeoutMs = this.toBoundedInt(process.env.N8N_HTTP_TIMEOUT_MS, 9000, 1000, 120000);
    this.defaultRetries = this.toBoundedInt(process.env.N8N_HTTP_RETRIES, 1, 0, 5);
    this.ingestionTimeoutMs = this.toBoundedInt(process.env.N8N_INGESTION_TIMEOUT_MS, 10000, 1000, 120000);
    this.ingestionRetries = this.toBoundedInt(process.env.N8N_INGESTION_RETRIES, 2, 0, 5);
    this.kbSearchTimeoutMs = this.toBoundedInt(process.env.N8N_KB_SEARCH_TIMEOUT_MS, this.tutorKbTimeoutMs, 1000, 120000);
    this.kbSearchRetries = this.toBoundedInt(process.env.N8N_KB_SEARCH_RETRIES, 1, 0, 5);
    this.retryBackoffMs = this.toBoundedInt(process.env.N8N_RETRY_BACKOFF_MS, 300, 100, 5000);
  }

  private newTraceId(flow: string): string {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${flow}-${Date.now()}-${rand}`;
  }

  private safePublicError(flow: string, error?: string, statusCode?: number): string {
    const lower = String(error || '').toLowerCase();
    if (statusCode === 429 || lower.includes('rate')) {
      return `${flow} temporarily rate-limited. Please retry shortly.`;
    }
    if (statusCode === 401 || statusCode === 403) {
      return `${flow} authentication failed. Please check webhook credentials.`;
    }
    if (statusCode === 404) {
      return `${flow} webhook is unavailable.`;
    }
    if (lower.includes('timeout') || lower.includes('timed out')) {
      return `${flow} request timed out.`;
    }
    if (lower.includes('econnrefused') || lower.includes('socket hang up') || lower.includes('network')) {
      return `${flow} is currently unavailable.`;
    }
    return `${flow} request failed.`;
  }

  private readWebhookEnv(...keys: string[]): string | undefined {
    for (const key of keys) {
      const value = String(process.env[key] || '').trim();
      if (!value) continue;

      if (!/^https?:\/\//i.test(value)) {
        this.logger.warn(`[n8n-config] Ignoring non-http webhook URL in ${key}`);
        continue;
      }
      return value;
    }
    return undefined;
  }

  private toBoundedInt(input: unknown, fallback: number, min: number, max: number): number {
    const parsed = Number(input);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(parsed)));
  }

  private async wait(ms: number): Promise<void> {
    if (ms <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private shouldRetryRequest(statusCode?: number, message?: string): boolean {
    if (statusCode === 408 || statusCode === 425 || statusCode === 429) return true;
    if (typeof statusCode === 'number' && statusCode >= 500) return true;

    const lowerMessage = String(message || '').toLowerCase();
    return (
      lowerMessage.includes('timeout')
      || lowerMessage.includes('timed out')
      || lowerMessage.includes('econnreset')
      || lowerMessage.includes('econnrefused')
      || lowerMessage.includes('network')
      || lowerMessage.includes('socket hang up')
      || lowerMessage.includes('getaddrinfo')
    );
  }

  private async postWithRetry(
    webhook: string | undefined,
    payload: Record<string, unknown>,
    opts?: {
      timeoutMs?: number;
      retries?: number;
      flow?: string;
    },
  ): Promise<{ ok: boolean; raw?: any; error?: string; publicError?: string; statusCode?: number; attempts: number; traceId: string }> {
    const flowName = String(opts?.flow || 'n8n');
    const traceId = this.newTraceId(flowName);

    if (!webhook) {
      return {
        ok: false,
        error: 'Webhook not configured',
        publicError: this.safePublicError(flowName, 'Webhook not configured'),
        attempts: 0,
        traceId,
      };
    }

    const timeoutMs = this.toBoundedInt(opts?.timeoutMs, this.defaultTimeoutMs, 500, 120000);
    const retries = this.toBoundedInt(opts?.retries, this.defaultRetries, 0, 5);
    const maxAttempts = retries + 1;

    let lastError = 'Webhook invocation failed';
    let lastStatusCode: number | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await firstValueFrom(this.httpService.post(webhook, payload, { timeout: timeoutMs }));
        this.logger.log(`[${flowName}] trace=${traceId} success attempt=${attempt}/${maxAttempts}`);
        return {
          ok: true,
          raw: response.data,
          attempts: attempt,
          traceId,
        };
      } catch (error: any) {
        lastStatusCode = Number(error?.response?.status);
        lastError = String(error?.message || 'Webhook invocation failed');

        const retryable = this.shouldRetryRequest(Number.isFinite(lastStatusCode) ? lastStatusCode : undefined, lastError);
        const exhausted = attempt >= maxAttempts;
        this.logger.warn(`[${flowName}] trace=${traceId} request failed attempt=${attempt}/${maxAttempts} status=${lastStatusCode || 'n/a'} retryable=${retryable} message=${lastError}`);

        if (!retryable || exhausted) {
          break;
        }

        const backoff = this.retryBackoffMs * attempt;
        await this.wait(backoff);
      }
    }

    return {
      ok: false,
      error: lastError,
      publicError: this.safePublicError(flowName, lastError, Number.isFinite(lastStatusCode) ? lastStatusCode : undefined),
      statusCode: Number.isFinite(lastStatusCode) ? lastStatusCode : undefined,
      attempts: maxAttempts,
      traceId,
    };
  }

  private resolveTutorKnowledgeBaseWebhook(): string | undefined {
    const preferred = this.resolveKbRetrievalWebhook();
    const fallback = this.readWebhookEnv('N8N_TUTOR_WEBHOOK');

    if (preferred) {
      this.logger.log(`[tutor-kb] Using webhook URL from N8N_TUTOR_KB_WEBHOOK: ${preferred}`);
      return preferred;
    }

    if (fallback) {
      this.logger.log(`[tutor-kb] Using fallback webhook URL from N8N_TUTOR_WEBHOOK: ${fallback}`);
      return fallback;
    }

    this.logger.warn('[tutor-kb] Webhook missing. Set N8N_TUTOR_KB_WEBHOOK or N8N_TUTOR_WEBHOOK.');
    return undefined;
  }

  private normalizeSourceLabels(input: any): string[] {
    if (!Array.isArray(input)) return [];

    const labels = input
      .map((source: any) => {
        if (typeof source === 'string') return source.trim();
        if (!source || typeof source !== 'object') return '';
        return String(
          source.fileName
          || source.title
          || source.name
          || source.source
          || source.id
          || '',
        ).trim();
      })
      .filter((value: string) => value.length > 0);

    return Array.from(new Set(labels));
  }

  private successFlow<T>(flow: N8nFlowName, data: T, raw?: any): N8nFlowResult<T> {
    return {
      ok: true,
      flow,
      provider: 'n8n',
      data,
      raw,
    };
  }

  private fallbackFlow<T>(flow: N8nFlowName, error: string, raw?: any): N8nFlowResult<T> {
    return {
      ok: false,
      flow,
      provider: 'fallback',
      data: null,
      error,
      raw,
    };
  }

  private normalizeTutorAnswerMode(value: any, fallback: N8nTutorAnswerMode): N8nTutorAnswerMode {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'grounded') return 'grounded';
    if (raw === 'hybrid') return 'hybrid';
    if (raw === 'general') return 'general';
    return fallback;
  }

  private normalizeTutorResult(raw: any, fallbackMode: N8nTutorAnswerMode): N8nTutorResult {
    const payload = Array.isArray(raw) ? raw[0] : raw;

    const content = String(
      payload?.answer
      || payload?.content
      || payload?.message
      || payload?.response
      || payload?.data?.answer
      || payload?.data?.content
      || payload?.data?.message
      || '',
    ).trim();

    const sources = this.normalizeSourceLabels(payload?.sources || payload?.references || payload?.data?.sources);

    const inferredNoMatch = /no\s+(relevant|matching|reliable)\s+(files?|sources?|context|evidence)/i.test(content)
      || /could\s+not\s+find/i.test(content);

    const noMatch = Boolean(payload?.noMatch || payload?.no_match || (sources.length === 0 && inferredNoMatch));

    const answerMode = this.normalizeTutorAnswerMode(
      payload?.answerMode || payload?.mode || payload?.data?.answerMode,
      sources.length > 0 ? 'grounded' : fallbackMode,
    );

    return {
      ok: content.length > 0,
      content,
      answerMode,
      sources,
      noMatch,
      raw: payload,
    };
  }

  private normalizeDoubtHelperResult(raw: any): N8nDoubtHelperResult | null {
    const payload = Array.isArray(raw) ? raw[0] : raw;

    const summary = String(
      payload?.summary
      || payload?.answer
      || payload?.content
      || payload?.message
      || payload?.data?.summary
      || payload?.data?.answer
      || payload?.data?.content
      || '',
    ).trim();

    if (!summary) return null;

    const title = String(payload?.title || payload?.data?.title || '').trim() || undefined;
    const keyPointsRaw = payload?.keyPoints || payload?.key_points || payload?.data?.keyPoints || [];
    const keyPoints = Array.isArray(keyPointsRaw)
      ? keyPointsRaw.map((point: any) => String(point || '').trim()).filter((point: string) => point.length > 0)
      : [];

    return {
      summary,
      title,
      keyPoints,
    };
  }

  private normalizeFacultyQuizResult(raw: any): N8nFacultyQuizResult {
    const payload = Array.isArray(raw) ? raw[0] : raw;
    const questions = Array.isArray(payload?.questions)
      ? payload.questions
      : Array.isArray(payload?.data?.questions)
        ? payload.data.questions
        : Array.isArray(payload?.quiz?.questions)
          ? payload.quiz.questions
          : [];

    const sources = this.normalizeSourceLabels(
      payload?.sources
      || payload?.references
      || payload?.data?.sources
      || payload?.quiz?.sources,
    );

    const noMatch = Boolean(
      payload?.noMatch
      || payload?.no_match
      || payload?.data?.noMatch
      || payload?.data?.no_match
      || (questions.length === 0 && sources.length === 0),
    );

    return {
      questions: Array.isArray(questions) ? questions : [],
      sources,
      noMatch,
    };
  }

  private compactRetrievedChunks(input: RetrievedChunkPayload[] | undefined): any[] {
    if (!Array.isArray(input)) return [];

    return input
      .slice(0, 8)
      .map((chunk) => ({
        id: chunk.id,
        kbId: chunk.kbId,
        fileName: chunk.fileName || chunk.title || 'Unknown source',
        title: chunk.title || chunk.fileName || 'Untitled',
        content: String(chunk.content || '').slice(0, 1200),
        chunkIndex: Number(chunk.chunkIndex || 0),
        relevanceScore: Number(chunk.relevanceScore || 0),
        relevanceStatus: chunk.relevanceStatus || 'partial',
        metadata: chunk.metadata || {},
      }))
      .filter((chunk) => chunk.content.length > 0);
  }

  private normalizeTutorKnowledgeBaseMatches(input: unknown): N8nTutorKnowledgeBaseMatch[] {
    if (!Array.isArray(input)) return [];

    const normalized = input
      .map((row): N8nTutorKnowledgeBaseMatch | null => {
        if (typeof row === 'string') {
          const title = row.trim();
          return title ? { title } : null;
        }

        if (!row || typeof row !== 'object') return null;
        const record = row as Record<string, unknown>;

        const title = String(
          record.title
          || record.fileName
          || record.name
          || record.source
          || record.id
          || '',
        ).trim();

        if (!title) return null;

        const snippet = String(
          record.snippet
          || record.excerpt
          || record.content
          || record.text
          || '',
        ).trim() || undefined;

        const pageRaw = record.page ?? record.pageNumber;
        const numericPage = Number(pageRaw);
        const page = Number.isFinite(numericPage)
          ? numericPage
          : String(pageRaw || '').trim() || undefined;

        const sourceType = String(record.sourceType || record.fileType || '').trim() || undefined;

        return {
          title,
          snippet,
          page,
          sourceType,
        };
      })
      .filter((row): row is N8nTutorKnowledgeBaseMatch => row !== null);

    const dedup = new Map<string, N8nTutorKnowledgeBaseMatch>();
    for (const row of normalized) {
      const key = `${row.title}::${row.snippet || ''}::${row.page || ''}`;
      if (!dedup.has(key)) dedup.set(key, row);
    }

    return [...dedup.values()];
  }

  private normalizeTutorKnowledgeBaseResponse(raw: unknown): N8nTutorKnowledgeBaseResult {
    const payload = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | undefined;
    const data = payload?.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : undefined;

    const answer = String(
      payload?.answer
      || payload?.content
      || data?.answer
      || data?.content
      || '',
    ).trim();

    const matches = this.normalizeTutorKnowledgeBaseMatches(
      payload?.matches
      || payload?.sources
      || payload?.references
      || data?.matches
      || data?.sources
      || data?.references
      || [],
    );

    const explicitSuccess = payload?.success === true || data?.success === true;
    const explicitNoMatch = payload?.success === false || data?.success === false;

    const message = String(payload?.message || data?.message || '').trim();
    const normalizedMessage = message.toLowerCase();
    const indicatesUnavailable = /unavailable|timeout|failed|error|down/.test(normalizedMessage);

    if (indicatesUnavailable) {
      return {
        success: false,
        answer: '',
        matches: [],
        message: 'Knowledge base is currently unavailable.',
        raw: payload,
      };
    }

    if (explicitSuccess || answer.length > 0 || matches.length > 0) {
      return {
        success: true,
        answer,
        matches,
        message: 'Knowledge base result found',
        raw: payload,
      };
    }

    if (explicitNoMatch || !indicatesUnavailable) {
      return {
        success: false,
        answer: '',
        matches: [],
        message: 'No relevant knowledge base content found.',
        raw: payload,
      };
    }

    return {
      success: false,
      answer: '',
      matches: [],
      message: 'Knowledge base is currently unavailable.',
      raw: payload,
    };
  }

  async searchTutorKnowledgeBase(data: {
    question: string;
    userId?: string;
    chatId?: string;
    filters?: {
      subject?: string;
      chapter?: string;
      subtopic?: string;
      fileIds?: string[];
    };
  }): Promise<N8nTutorKnowledgeBaseResult> {
    const retrieval = await this.triggerKbRetrievalWorkflow(data);
    return {
      success: retrieval.success,
      answer: retrieval.answer,
      matches: retrieval.matches,
      message: retrieval.message,
      raw: retrieval.raw,
    };
  }

  async triggerKbRetrievalWorkflow(data: {
    question: string;
    userId?: string;
    chatId?: string;
    filters?: {
      subject?: string;
      chapter?: string;
      subtopic?: string;
      fileIds?: string[];
    };
  }): Promise<N8nKbRetrievalWorkflowResult> {
    const webhook = this.resolveTutorKnowledgeBaseWebhook();
    if (!webhook) {
      this.logger.warn('[tutor-kb] fallback used reason=webhook_missing');
      return {
        success: false,
        answer: '',
        matches: [],
        message: 'Knowledge base is currently unavailable.',
        provider: 'fallback',
      };
    }

    const payload = {
      question: String(data.question || '').trim(),
      userId: String(data.userId || '').trim() || undefined,
      chatId: String(data.chatId || '').trim() || undefined,
      filters: {
        subject: String(data.filters?.subject || '').trim() || undefined,
        chapter: String(data.filters?.chapter || '').trim() || undefined,
        subtopic: String(data.filters?.subtopic || '').trim() || undefined,
        fileIds: Array.isArray(data.filters?.fileIds)
          ? data.filters?.fileIds.map((id) => String(id || '').trim()).filter((id) => id.length > 0)
          : [],
      },
    };

    this.logger.log(`[tutor-kb] request start webhook=${webhook} questionLength=${payload.question.length} fileIds=${payload.filters.fileIds.length}`);

    const response = await this.postWithRetry(webhook, payload, {
      timeoutMs: this.kbSearchTimeoutMs,
      retries: this.kbSearchRetries,
      flow: 'tutor-kb',
    });

    if (!response.ok) {
      this.logger.warn(`[tutor-kb] trace=${response.traceId} error handled message=${response.error || 'Webhook request failed'}`);
      this.logger.warn('[tutor-kb] fallback used reason=handled_error');
      return {
        success: false,
        answer: '',
        matches: [],
        message: 'Knowledge base is currently unavailable.',
        provider: 'fallback',
      };
    }

    const normalized = this.normalizeTutorKnowledgeBaseResponse(response.raw);
    this.logger.log(`[tutor-kb] response received success=${normalized.success} matches=${normalized.matches.length} message=${normalized.message}`);

    if (!normalized.success) {
      this.logger.warn(`[tutor-kb] fallback used message=${normalized.message}`);
    }

    return {
      ...normalized,
      provider: normalized.success ? 'n8n' : 'fallback',
    };
  }

  private async invokeTutorWebhook(
    webhook: string | undefined,
    payload: Record<string, unknown>,
    fallbackMode: N8nTutorAnswerMode,
  ): Promise<N8nTutorResult | null> {
    const response = await this.postWithRetry(webhook, payload, {
      timeoutMs: this.defaultTimeoutMs,
      retries: this.defaultRetries,
      flow: 'ai-tutor',
    });

    if (!response.ok) {
      this.logger.error(`[ai-tutor] trace=${response.traceId} ${response.error || 'unknown error'}`);
      return null;
    }

    return this.normalizeTutorResult(response.raw, fallbackMode);
  }

  private async invokeWebhook(
    webhook: string | undefined,
    payload: Record<string, unknown>,
    opts?: { timeoutMs?: number; retries?: number; flow?: string },
  ): Promise<{ ok: boolean; raw?: any; error?: string }> {
    const response = await this.postWithRetry(webhook, payload, {
      timeoutMs: opts?.timeoutMs,
      retries: opts?.retries,
      flow: opts?.flow,
    });

    return response.ok
      ? { ok: true, raw: response.raw }
      : { ok: false, error: response.publicError || 'Webhook invocation failed' };
  }

  private resolveKbIngestionWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_KB_INGESTION_WEBHOOK', 'N8N_KNOWLEDGE_BASE_INGESTION_WEBHOOK');
  }

  private resolveKbRetrievalWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_KB_SEARCH_WEBHOOK', 'N8N_KB_RETRIEVAL_WEBHOOK', 'N8N_TUTOR_KB_WEBHOOK');
  }

  private resolveAssessmentWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_ASSESSMENT_WEBHOOK');
  }

  private resolveTutorGeneralWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_TUTOR_GENERAL_WEBHOOK', 'N8N_TUTOR_WEBHOOK');
  }

  private resolveDoubtHelperWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_DOUBT_HELPER_WEBHOOK', 'N8N_DOUBT_SUMMARY_WEBHOOK');
  }

  private resolveFacultyQuizWebhook(): string | undefined {
    return this.readWebhookEnv('N8N_FACULTY_QUIZ_WEBHOOK', 'N8N_ASSESSMENT_WEBHOOK');
  }

  private buildKnowledgeBaseCallbackUrl(): string | undefined {
    const explicit = String(process.env.N8N_KB_CALLBACK_URL || '').trim();
    if (explicit) return explicit;

    const publicBase = String(
      process.env.BACKEND_PUBLIC_URL
      || process.env.PUBLIC_API_BASE_URL
      || process.env.APP_BASE_URL
      || '',
    ).trim();

    if (!publicBase) return undefined;
    return `${publicBase.replace(/\/$/, '')}/knowledge-base/webhook`;
  }

  private normalizeKbIngestionTriggerResponse(raw: any): {
    accepted: boolean;
    queued: boolean;
    message: string;
    raw?: any;
  } {
    const payload = Array.isArray(raw) ? raw[0] : raw;

    if (!payload || (typeof payload === 'object' && Object.keys(payload).length === 0)) {
      return {
        accepted: true,
        queued: true,
        message: 'Ingestion accepted by n8n.',
        raw: payload,
      };
    }

    const status = String(payload?.status || payload?.state || payload?.result || '').trim().toLowerCase();
    const explicitAccepted = payload?.accepted === true || payload?.ok === true || payload?.success === true;
    const explicitRejected = payload?.accepted === false || payload?.ok === false || payload?.success === false;

    const queued = payload?.queued === true || ['queued', 'accepted', 'processing', 'started', 'running'].includes(status);
    const accepted = explicitRejected ? false : (explicitAccepted || queued);
    const message = String(payload?.message || payload?.detail || (accepted ? 'Ingestion queued in n8n.' : 'n8n did not accept ingestion request.')).trim();

    return {
      accepted,
      queued: accepted && queued,
      message,
      raw: payload,
    };
  }

  /**
   * Trigger the Knowledge Base Ingestion Workflow
   */
  async triggerKbIngestion(data: {
    fileId: string;
    fileUrl: string;
    fileName?: string;
    mimeType?: string;
    fileType: string;
    workspace: string;
  }): Promise<N8nKbIngestionTriggerResult> {
    const webhook = this.resolveKbIngestionWebhook();
    if (!webhook) {
      this.logger.warn('N8N KB ingestion webhook not configured. Falling back to internal ingestion.');
      return {
        accepted: false,
        queued: false,
        provider: 'fallback',
        message: 'N8N KB ingestion webhook is not configured.',
      };
    }

    const fileId = String(data.fileId || '').trim();
    const fileUrl = String(data.fileUrl || '').trim();
    const workspace = String(data.workspace || '').trim();
    if (!fileId || !fileUrl || !workspace) {
      this.logger.warn('Skipping n8n KB ingestion trigger due to invalid payload fields.');
      return {
        accepted: false,
        queued: false,
        provider: 'fallback',
        message: 'Missing required ingestion payload fields (fileId, fileUrl, workspace).',
      };
    }

    const payload = {
      fileId,
      fileUrl,
      fileName: String(data.fileName || '').trim() || undefined,
      mimeType: String(data.mimeType || '').trim() || undefined,
      fileType: String(data.fileType || '').trim(),
      workspace,
      callbackUrl: this.buildKnowledgeBaseCallbackUrl(),
      metadata: {
        source: 'wilp-nexus-backend',
        triggeredAt: new Date().toISOString(),
      },
    };

    this.logger.log(`Triggering KB Ingestion workflow for file=${payload.fileId} workspace=${payload.workspace}`);

    const response = await this.postWithRetry(webhook, payload, {
      timeoutMs: this.ingestionTimeoutMs,
      retries: this.ingestionRetries,
      flow: 'kb-ingestion',
    });

    if (!response.ok) {
      this.logger.warn(`[kb-ingestion] trace=${response.traceId} failed: ${response.error || 'unknown error'}`);
      return {
        accepted: false,
        queued: false,
        provider: 'fallback',
        message: response.publicError || 'Failed to trigger n8n ingestion.',
      };
    }

    const normalized = this.normalizeKbIngestionTriggerResponse(response.raw);
    return {
      accepted: normalized.accepted,
      queued: normalized.queued,
      provider: normalized.accepted ? 'n8n' : 'fallback',
      message: normalized.message,
      raw: normalized.raw,
    };
  }

  /**
   * Trigger Assessment Generation Workflow
   */
  async generateAssessment(data: {
    subject: string;
    topic?: string;
    kbIds?: string[];
    difficulty?: string;
    questionCount?: number;
    questionTypes?: string[];
    manualInstructions?: string;
    useRag?: boolean;
    retrievedChunks?: RetrievedChunkPayload[];
    sources?: string[];
    retrievalContext?: string;
  }) {
    const webhook = this.resolveAssessmentWebhook();
    if (!webhook) {
      this.logger.warn('Assessment webhook not set. Using internal service.');
        return null;
    }

    try {
      this.logger.log('Triggering Assessment Generation workflow');
      // Compact payload: only send essentials
      const payload = {
        subject: data.subject,
        topic: data.topic,
        kbIds: data.kbIds,
        difficulty: data.difficulty,
        questionCount: data.questionCount,
        questionTypes: data.questionTypes,
        manualInstructions: data.manualInstructions,
        useRag: data.useRag,
        retrievedChunks: this.compactRetrievedChunks(data.retrievedChunks),
        retrievalContext: String(data.retrievalContext || '').slice(0, 12000),
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
      const response = await this.postWithRetry(webhook, payload, {
        timeoutMs: this.defaultTimeoutMs,
        retries: this.defaultRetries,
        flow: 'assessment-generation',
      });
      return response.ok ? response.raw : null; // Expected format: { questions: [...] }
    } catch (error: any) {
      this.logger.error(`Error triggering Assessment workflow: ${error?.message || error}`);
      return null;
    }
  }

  /**
   * Trigger AI Tutor Workflow
   */
  async askTutor(data: {
    query: string;
    context?: any[];
    studentId?: string;
  }) {
    const result = await this.askTutorGeneral(data);
    return result?.raw || null;
  }

  async askTutorGeneral(data: {
    query: string;
    context?: any[];
    studentId?: string;
    metadata?: Record<string, unknown>;
  }): Promise<N8nTutorResult | null> {
    const flow = await this.orchestrateGeneralAnswer(data);
    return flow.ok ? flow.data : null;
  }

  async askTutorKnowledgeBase(data: {
    query: string;
    context?: any[];
    studentId?: string;
    subjectId?: number;
    chapterId?: string;
    subtopicId?: string;
    selectedFileIds?: string[];
    metadata?: Record<string, unknown>;
    retrievedChunks?: RetrievedChunkPayload[];
    sources?: string[];
  }): Promise<N8nTutorResult | null> {
    const flow = await this.orchestrateKnowledgeBaseAnswer(data);
    return flow.ok ? flow.data : null;
  }

  async orchestrateGeneralAnswer(data: {
    query: string;
    context?: any[];
    studentId?: string;
    metadata?: Record<string, unknown>;
  }): Promise<N8nFlowResult<N8nTutorResult>> {
    const webhook = this.resolveTutorGeneralWebhook();
    const result = await this.invokeTutorWebhook(
      webhook,
      {
        query: data.query,
        context: data.context,
        studentId: data.studentId,
        retrievalMode: 'general',
        metadata: data.metadata,
      },
      'general',
    );

    if (result?.ok) {
      return this.successFlow('general-answer', result, result.raw);
    }

    return this.fallbackFlow('general-answer', 'General answer orchestration did not return usable content', result?.raw);
  }

  async orchestrateKnowledgeBaseAnswer(data: {
    query: string;
    context?: any[];
    studentId?: string;
    subjectId?: number;
    chapterId?: string;
    subtopicId?: string;
    selectedFileIds?: string[];
    metadata?: Record<string, unknown>;
    retrievedChunks?: RetrievedChunkPayload[];
    sources?: string[];
  }): Promise<N8nFlowResult<N8nTutorResult>> {
    const kb = await this.searchTutorKnowledgeBase({
      question: data.query,
      userId: data.studentId,
      chatId: String((data.metadata as Record<string, unknown> | undefined)?.chatId || '').trim() || undefined,
      filters: {
        subject: data.subjectId != null ? String(data.subjectId) : undefined,
        chapter: data.chapterId,
        subtopic: data.subtopicId,
        fileIds: Array.isArray(data.selectedFileIds) ? data.selectedFileIds : [],
      },
    });

    if (kb.success) {
      const kbSources = Array.from(new Set(kb.matches.map((match) => match.title).filter((title) => title.length > 0)));
      const fallbackSources = Array.isArray(data.sources)
        ? data.sources.map((source) => String(source || '').trim()).filter((source) => source.length > 0)
        : [];
      const sources = kbSources.length > 0 ? kbSources : Array.from(new Set(fallbackSources));
      const raw = {
        references: kb.matches.map((match) => ({
          fileName: match.title,
          snippet: match.snippet,
          page: match.page,
          fileType: match.sourceType,
        })),
      };

      return this.successFlow(
        'knowledge-base-grounded-answer',
        {
          ok: true,
          content: kb.answer,
          answerMode: sources.length > 0 ? 'grounded' : 'hybrid',
          sources,
          noMatch: false,
          raw,
        },
        raw,
      );
    }

    return this.fallbackFlow(
      'knowledge-base-grounded-answer',
      kb.message || 'Knowledge-base grounded orchestration did not return usable content',
      kb.raw,
    );
  }

  async orchestrateDoubtHelperSummary(data: {
    title: string;
    description: string;
    subject?: string;
    category?: string;
    responses?: string[];
    metadata?: Record<string, unknown>;
  }): Promise<N8nFlowResult<N8nDoubtHelperResult>> {
    const webhook = this.resolveDoubtHelperWebhook();
    const invocation = await this.invokeWebhook(webhook, {
      title: data.title,
      description: data.description,
      subject: data.subject,
      category: data.category,
      responses: Array.isArray(data.responses) ? data.responses : [],
      metadata: data.metadata,
      flow: 'doubt-helper',
    }, {
      timeoutMs: this.defaultTimeoutMs,
      retries: this.defaultRetries,
      flow: 'doubt-helper',
    });

    if (!invocation.ok) {
      this.logger.warn(`[doubt-helper] ${invocation.error}`);
      return this.fallbackFlow('doubt-helper', invocation.error || 'Doubt helper orchestration failed', invocation.raw);
    }

    const normalized = this.normalizeDoubtHelperResult(invocation.raw);
    if (!normalized) {
      return this.fallbackFlow('doubt-helper', 'Doubt helper orchestration returned empty summary', invocation.raw);
    }

    return this.successFlow('doubt-helper', normalized, invocation.raw);
  }

  async orchestrateFacultyQuizGeneration(data: {
    subject: string;
    module?: string;
    topic?: string;
    subtopic?: string;
    manualInput: string;
    difficulty?: string;
    questionCount?: number;
    questionTypes?: string[];
    selectedFileIds?: string[];
    useRag?: boolean;
    retrievedChunks?: RetrievedChunkPayload[];
    retrievalContext?: string;
    sources?: string[];
    metadata?: Record<string, unknown>;
  }): Promise<N8nFlowResult<N8nFacultyQuizResult>> {
    const webhook = this.resolveFacultyQuizWebhook();
    const invocation = await this.invokeWebhook(webhook, {
      subject: data.subject,
      module: data.module,
      topic: data.topic,
      subtopic: data.subtopic,
      manualInput: data.manualInput,
      difficulty: data.difficulty,
      questionCount: data.questionCount,
      questionTypes: Array.isArray(data.questionTypes) ? data.questionTypes : [],
      selectedFileIds: Array.isArray(data.selectedFileIds) ? data.selectedFileIds : [],
      useRag: Boolean(data.useRag),
      retrievedChunks: this.compactRetrievedChunks(data.retrievedChunks),
      retrievalContext: String(data.retrievalContext || '').slice(0, 12000),
      sources: Array.isArray(data.sources) ? data.sources : [],
      metadata: data.metadata,
      flow: 'faculty-quiz-generation',
    }, {
      timeoutMs: this.defaultTimeoutMs,
      retries: this.defaultRetries,
      flow: 'faculty-quiz-generation',
    });

    if (!invocation.ok) {
      this.logger.warn(`[faculty-quiz-generation] ${invocation.error}`);
      return this.fallbackFlow(
        'faculty-quiz-generation',
        invocation.error || 'Faculty quiz orchestration failed',
        invocation.raw,
      );
    }

    const normalized = this.normalizeFacultyQuizResult(invocation.raw);
    if (!Array.isArray(normalized.questions) || normalized.questions.length === 0) {
      return this.fallbackFlow(
        'faculty-quiz-generation',
        'Faculty quiz orchestration returned no questions',
        invocation.raw,
      );
    }

    return this.successFlow('faculty-quiz-generation', normalized, invocation.raw);
  }
}
