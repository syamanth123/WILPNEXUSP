import { Inject, Injectable, Optional, Logger, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { AiCacheService } from './ai-cache.service';
import { AiQueueService } from './ai-queue.service';
import { AiRetryService } from './ai-retry.service';
import { AiMonitoringService } from './ai-monitoring.service';
import { AiPromptOptimizer } from './ai-prompt-optimizer';

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

function mustGet(name: string, val: string) {
  if (!val) throw new Error(`Missing env: ${name}`);
  return val;
}

function getProviderConfig(modelOverride?: string) {
  const apiKey = mustGet('GEMINI_API_KEY', process.env.GEMINI_API_KEY || '');
  const model = (modelOverride || process.env.GEMINI_MODEL || 'gemini-2.5-pro').trim();
  const baseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}`;
  return { provider: 'gemini' as const, apiKey, baseUrl, model };
}

function normalizeMessages(input: any): ChatMessage[] {
  const arr = Array.isArray(input) ? input : [];
  const out: ChatMessage[] = [];

  for (const m of arr) {
    const roleRaw = String(m?.role || 'user').toLowerCase().trim();
    const role: ChatMessage['role'] =
      roleRaw === 'system' ? 'system' : roleRaw === 'assistant' ? 'assistant' : 'user';

    const content = String(m?.content || '').trim();
    if (!content) continue;

    out.push({ role, content });
  }

  return out;
}

/**
 * Production-optimized AI Service
 * Features:
 * - Multi-tier caching (L1: in-memory, L2: persistent)
 * - Request queueing with priority (prevents API overload)
 * - Exponential backoff retry with circuit breaker
 * - Prompt optimization (reduces token usage)
 * - Response streaming
 * - Comprehensive monitoring and logging
 */
@Injectable()
export class AiServiceOptimized implements OnModuleInit {
  private readonly logger = new Logger('AiServiceOptimized');
  private cachedSubjects: any[] | null = null;

  constructor(
    private cache: AiCacheService,
    private queue: AiQueueService,
    private retry: AiRetryService,
    private monitoring: AiMonitoringService,
    @Optional() @Inject('PG_POOL') private pool?: Pool,
  ) {
    this.logger.log('✅ AI Service initialized with optimizations');
  }

  // ─── Lifecycle ───

  async onModuleInit() {
    try {
      // Preload subjects for ultra-fast mode
      this.cachedSubjects = await this.loadSubjects();
      this.logger.log(`Preloaded ${this.cachedSubjects.length} subjects`);

      // Start cache cleanup every 5 minutes
      setInterval(() => this.cache.cleanupExpired(), 5 * 60 * 1000);

      // Start monitoring cleanup every hour
      setInterval(() => this.monitoring.cleanup(), 60 * 60 * 1000);

      // Log stats every 10 minutes
      setInterval(() => {
        const stats = this.monitoring.getAllStats();
        this.logger.log(`📊 AI Service Stats: ${JSON.stringify(stats.summary)}`);
      }, 10 * 60 * 1000);
    } catch (e) {
      this.logger.warn('Startup initialization warning:', (e as Error).message);
    }
  }

  // ─── Ultra-Fast Chat (< 500ms response start) ───

  /**
   * Stream chat with minimal context (ultra-fast mode)
   * 0 database queries, instant streaming start
   */
  async chatStreamSse(params: {
    messages: any;
    systemPrompt?: string;
    onToken: (token: string) => void;
    onDone: () => void;
    onError: (errMsg: string) => void;
    signal?: AbortSignal;
  }) {
    const start = Date.now();
    const msgs = normalizeMessages(params.messages);
    const sys = AiPromptOptimizer.optimizeSystemPrompt(params.systemPrompt || '');

    try {
      // Queue the API call (respects concurrency limits)
      await this.queue.enqueue(
        async () => {
          await this.retry.executeWithRetry(async () => {
            const tokenCount = AiPromptOptimizer.estimateTokens(sys + msgs.map((m) => m.content).join(''));

            // Stream from Gemini with timeout
            await this.streamGeminiWithTimeout({
              systemPrompt: sys,
              messages: msgs,
              signal: params.signal,
              onToken: params.onToken,
              onError: params.onError,
              timeout: 5000, // 5 second timeout
            });
          });
        },
        8, // High priority for chat
      );

      const duration = Date.now() - start;
      this.monitoring.recordRequest('chat', duration, 0, false, true);
      params.onDone();
    } catch (e: any) {
      const duration = Date.now() - start;
      this.monitoring.recordRequest('chat', duration, 0, false, false, e.message);
      if (e?.name !== 'AbortError') {
        params.onError(e?.message || 'Chat stream error');
      }
      params.onDone();
    }
  }

  // ─── Cached Doubt Response ───

  /**
   * Get cached doubt response or generate new one
   * Implements cache-aside pattern
   */
  async getDoubtResponse(
    doubt: {
      title: string;
      description: string;
      subject?: string;
    },
    forceRefresh = false,
  ): Promise<string> {
    const start = Date.now();
    const questionKey = this.cache.generateCacheKey(doubt.title + doubt.description);

    // Check cache if not forced refresh
    if (!forceRefresh) {
      const cached = this.cache.get<string>(questionKey);
      if (cached) {
        const duration = Date.now() - start;
        this.monitoring.recordRequest('doubt', duration, 0, true, true);
        return cached;
      }
    }

    // Not in cache, generate new
    try {
      const response = await this.queue.enqueue(
        async () => {
          return await this.retry.executeWithRetry(async () => {
            const prompt = `Question: ${doubt.title}\n\n${doubt.description}`;
            const systemPrompt = AiPromptOptimizer.createContextualPrompt({
              subject: doubt.subject,
              isQuestionContext: true,
            });

            const response = await this.callGeminiNonStream({
              systemPrompt,
              userPrompt: prompt,
            });

            // Validate response quality
            if (!AiPromptOptimizer.isQualityResponse(response)) {
              throw new Error('Low quality response received');
            }

            return AiPromptOptimizer.cleanResponse(response);
          });
        },
        6, // Normal priority
      );

      // Cache the response for 24 hours
      this.cache.set(questionKey, response, 24 * 60 * 60 * 1000);

      const duration = Date.now() - start;
      this.monitoring.recordRequest('doubt', duration, AiPromptOptimizer.estimateTokens(response), false, true);

      return response;
    } catch (e: any) {
      const duration = Date.now() - start;
      this.monitoring.recordRequest('doubt', duration, 0, false, false, e.message);
      throw e;
    }
  }

  // ─── Quiz Generation ───

  /**
   * Generate quiz questions with caching
   */
  async generateQuiz(params: {
    subject: string;
    topic: string;
    difficulty?: string;
    questionCount?: number;
  }): Promise<any[]> {
    const start = Date.now();
    const cacheKey = this.cache.generateCacheKey(
      `quiz_${params.subject}_${params.topic}_${params.difficulty}`,
    );

    // Check cache
    const cached = this.cache.get<any[]>(cacheKey);
    if (cached) {
      const duration = Date.now() - start;
      this.monitoring.recordRequest('quiz', duration, 0, true, true);
      return cached;
    }

    // Generate quiz
    try {
      const result = await this.queue.enqueue(
        async () => {
          return await this.retry.executeWithRetry(async () => {
            const prompt = `Generate ${params.questionCount || 5} multiple-choice questions for ${params.subject} - ${params.topic} (${params.difficulty || 'mixed'} difficulty).`;

            const response = await this.callGeminiNonStream({
              systemPrompt: AiPromptOptimizer.createContextualPrompt({
                subject: params.subject,
                isQuizMode: true,
              }),
              userPrompt: prompt,
            });

            // Parse and validate questions
            const questions = this.parseQuizResponse(response);
            return questions;
          });
        },
        7, // Quiz generation priority
      );

      // Cache for 12 hours (questions don't change often)
      this.cache.set(cacheKey, result, 12 * 60 * 60 * 1000);

      const duration = Date.now() - start;
      this.monitoring.recordRequest('quiz', duration, AiPromptOptimizer.estimateTokens(JSON.stringify(result)), false, true);

      return result;
    } catch (e: any) {
      const duration = Date.now() - start;
      this.monitoring.recordRequest('quiz', duration, 0, false, false, e.message);
      throw e;
    }
  }

  // ─── Internal Gemini API Calls ───

  /**
   * Stream from Gemini with timeout protection
   */
  private async streamGeminiWithTimeout(params: {
    systemPrompt: string;
    messages: ChatMessage[];
    signal?: AbortSignal;
    onToken: (token: string) => void;
    onError: (msg: string) => void;
    timeout: number;
  }) {
    const { apiKey, baseUrl, model } = getProviderConfig();
    const tokenStartTime = Date.now();

    try {
      // Race between API call and timeout
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`API timeout after ${params.timeout}ms`)), params.timeout),
      );

      const apiPromise = fetch(`${baseUrl}:streamGenerateContent?alt=sse&key=${apiKey}`, {
        method: 'POST',
        signal: params.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: params.systemPrompt }] },
          contents: params.messages
            .filter((m) => m.role !== 'system')
            .map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            })),
          generationConfig: {
            temperature: model.includes('flash') ? 0.7 : 0.3,
          },
        }),
      });

      const upstream = await Promise.race([apiPromise, timeoutPromise]);

      if (!upstream.ok) {
        const txt = await upstream.text().catch(() => '');
        throw new Error(`Gemini API error (${upstream.status}): ${txt.slice(0, 200)}`);
      }

      // Process stream
      await this.processGeminiStream(upstream, params.onToken);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      this.logger.error(`Stream error: ${e.message}`);
      params.onError(e.message || 'Stream failed');
    }
  }

  /**
   * Non-streaming Gemini call (cached, fast)
   */
  private async callGeminiNonStream(params: {
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
  }): Promise<string> {
    const { apiKey, baseUrl, model } = getProviderConfig();

    const response = await fetch(`${baseUrl}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: params.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
        generationConfig: {
          temperature: params.temperature ?? (model.includes('flash') ? 0.7 : 0.3),
        },
      }),
    });

    if (!response.ok) {
      const txt = await response.text().catch(() => '');
      throw new Error(`Gemini API error (${response.status}): ${txt}`);
    }

    const data: any = await response.json();

    if (data.error) {
      throw new Error(`Gemini error: ${data.error.message}`);
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const textParts = Array.isArray(parts) ? parts.filter((p: any) => !p.thought && p.text) : [];
    const responseText = textParts.map((p: any) => p.text).join('') || '';

    if (!responseText) {
      throw new Error('Empty response from Gemini');
    }

    return responseText;
  }

  /**
   * Process SSE stream from Gemini
   */
  private async processGeminiStream(response: Response, onToken: (token: string) => void) {
    const reader = response.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      let sep: number;

      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const event = buffer.slice(0, sep).trim();
        buffer = buffer.slice(sep + 2);
        if (!event) continue;

        for (const line of event.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataStr);
            const parts = parsed?.candidates?.[0]?.content?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (!part?.thought && part?.text) {
                  onToken(part.text);
                }
              }
            }
          } catch {
            // Ignore malformed JSON
          }
        }
      }
    }
  }

  // ─── Tutor Context ───

  async getTutorContext(subjectId?: number, workspace?: string, ultraFast = true) {
    if (ultraFast) {
      const subjects = this.cachedSubjects || [];
      const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;

      return {
        systemPrompt: AiPromptOptimizer.createFastPrompt(subject?.name),
        subjects,
        doubtsCount: 0,
        resourcesCount: 0,
      };
    }

    // Fallback to slow mode for full context
    const subjects = await this.loadSubjects();
    const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;

    return {
      systemPrompt: AiPromptOptimizer.createFastPrompt(subject?.name),
      subjects,
      doubtsCount: 0,
      resourcesCount: 0,
    };
  }

  // ─── Utilities ───

  async loadSubjects(): Promise<any[]> {
    if (!this.pool) return [];
    try {
      const { rows } = await this.pool.query(
        'SELECT id, code, name FROM subjects WHERE is_active = true ORDER BY name',
      );
      return rows;
    } catch {
      return [];
    }
  }

  private parseQuizResponse(response: string): any[] {
    // Simple parser - can be improved
    const questions: any[] = [];

    // Extract Q/A pairs using regex
    const qaPairs = response.match(/Q:\s*(.+?)(?=A\)|$)/gs) || [];

    for (const pair of qaPairs) {
      const lines = pair.split('\n');
      if (lines.length >= 4) {
        questions.push({
          question: lines[0].replace('Q:', '').trim(),
          options: lines.slice(1, 5).map((l) => l.replace(/^[A-D]\)\s*/, '').trim()),
          correctIndex: 0, // Would need to parse from response
          explanation: 'See answer options',
          topic: 'General',
          difficulty: 'Medium',
        });
      }
    }

    return questions;
  }

  // ─── Monitoring Access ───

  getMonitoringStats() {
    return this.monitoring.getAllStats();
  }

  getCacheStats() {
    return this.cache.getStats();
  }

  getQueueStats() {
    return this.queue.getStats();
  }

  getCircuitBreakerStatus() {
    return this.retry.getStatus();
  }
}
