import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { Pool } from 'pg';
import { ConfigService } from '../config/config.service';

/**
 * Unified AI Service - Single source of truth for all AI operations
 * Consolidates quiz generation, chat, caching, retries, and context loading
 * 
 * Key improvements:
 * - No duplicate code
 * - Centralized error handling
 * - Configurable via environment variables
 * - Request timeout handling
 * - Proper logging
 */
@Injectable()
export class UnifiedAiService {
  private readonly logger = new Logger('UnifiedAiService');
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private requestCache = new Map<string, { data: string; expiry: number }>();

  constructor(
    private readonly config: ConfigService,
    private pool?: Pool,
  ) {
    this.apiKey = config.geminiApiKey;
    this.model = config.geminiModel;
    this.baseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}`;

    // Validate on startup
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY must be set');
    }

    this.logger.log(`Initialized with model: ${this.model}`);
  }

  // ─────────────────────────────────────────────────────────────────
  // UNIFIED QUIZ GENERATION - Single method with configurable options
  // ─────────────────────────────────────────────────────────────────

  /**
   * Generate quiz questions
   * Supports three modes: DIRECT, KNOWLEDGE_BASE, STRICT
   */
  async generateQuiz(options: {
    // Mode selection
    mode?: 'direct' | 'knowledge_base' | 'strict'; // default: 'knowledge_base'

    // Direct mode: subject > chapter > topic
    subject?: string;
    chapter?: string;
    topic?: string;

    // Knowledge base mode: document-based
    workspaceId?: string;
    selectedKbIds?: string[];
    selectedModules?: string[];
    selectedTopics?: string[];

    // Common options
    difficulty?: 'Easy' | 'Medium' | 'Hard' | 'mixed';
    questionCount?: number; // default: 5, max: 20
    timeout?: number; // ms, default: 15000
  }): Promise<{
    questions: QuizQuestion[];
    topic?: string;
    difficulty?: string;
    mode?: string;
    generatedAt?: string;
    error?: string;
  }> {
    try {
      // Validate inputs
      const mode = options.mode || 'knowledge_base';
      const questionCount = Math.min(options.questionCount || 5, 20);
      const difficulty = options.difficulty || 'mixed';
      const timeout = options.timeout || 15000;

      // Route to appropriate implementation
      if (mode === 'direct' && options.subject && options.topic) {
        return await this._generateQuizDirect({
          subject: options.subject,
          chapter: options.chapter,
          topic: options.topic,
          difficulty,
          questionCount,
          timeout,
        });
      }

      if (mode === 'strict') {
        return await this._generateQuizStrict({
          selectedKbIds: options.selectedKbIds,
          selectedModules: options.selectedModules,
          selectedTopics: options.selectedTopics,
          difficulty,
          questionCount,
          timeout,
        });
      }

      // Default: knowledge base mode
      return await this._generateQuizFromKB({
        selectedKbIds: options.selectedKbIds,
        selectedTopics: options.selectedTopics,
        workspaceId: options.workspaceId,
        difficulty,
        questionCount,
        timeout,
      });
    } catch (error: any) {
      this.logger.error(`Quiz generation failed: ${error.message}`);
      return {
        questions: [],
        error: `Quiz generation failed: ${error.message}`,
      };
    }
  }

  /**
   * Direct quiz generation: Subject > Chapter > Topic (fastest, < 2 sec)
   */
  private async _generateQuizDirect(options: {
    subject: string;
    chapter?: string;
    topic: string;
    difficulty: string;
    questionCount: number;
    timeout: number;
  }): Promise<{ questions: QuizQuestion[]; topic: string; difficulty: string }> {
    const cacheKey = `quiz_direct_${options.subject}_${options.topic}_${options.difficulty}_${options.questionCount}`;
    
    // Check cache first
    const cached = this.requestCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      this.logger.debug('Returning cached quiz');
      try {
        return JSON.parse(cached.data);
      } catch {
        // Invalid cache, continue
      }
    }

    const prompt = this._buildDirectQuizPrompt(options);
    const result = await this._callGeminiWithTimeout(prompt, options.timeout);
    const questions = this._parseQuizResponse(result);

    // Cache result
    this.requestCache.set(cacheKey, {
      data: JSON.stringify({ questions, topic: options.topic, difficulty: options.difficulty }),
      expiry: Date.now() + this.config.aiResponseCacheTtlMs,
    });

    return { questions, topic: options.topic, difficulty: options.difficulty };
  }

  /**
   * Knowledge base mode: Load KB files + generate from them
   */
  private async _generateQuizFromKB(options: {
    selectedKbIds?: string[];
    selectedTopics?: string[];
    workspaceId?: string;
    difficulty: string;
    questionCount: number;
    timeout: number;
  }): Promise<{ questions: QuizQuestion[] }> {
    // Load KB content if IDs provided
    let kbContent = '';
    if (options.selectedKbIds?.length) {
      kbContent = await this._loadKBContent(options.selectedKbIds);
    }

    const prompt = this._buildKBQuizPrompt({
      kbContent,
      selectedTopics: options.selectedTopics,
      difficulty: options.difficulty,
      questionCount: options.questionCount,
    });

    const result = await this._callGeminiWithTimeout(prompt, options.timeout);
    const questions = this._parseQuizResponse(result);

    return { questions };
  }

  /**
   * Strict mode: Content-filtered quiz generation
   */
  private async _generateQuizStrict(options: {
    selectedKbIds?: string[];
    selectedModules?: string[];
    selectedTopics?: string[];
    difficulty: string;
    questionCount: number;
    timeout: number;
  }): Promise<{ questions: QuizQuestion[] }> {
    // Load module + topic context
    let moduleContext = '';
    if (options.selectedModules?.length) {
      moduleContext = await this._loadModuleContext(options.selectedModules);
    }

    const prompt = this._buildStrictQuizPrompt({
      moduleContext,
      selectedTopics: options.selectedTopics,
      difficulty: options.difficulty,
      questionCount: options.questionCount,
    });

    const result = await this._callGeminiWithTimeout(prompt, options.timeout);
    const questions = this._parseQuizResponse(result);

    return { questions };
  }

  // ─────────────────────────────────────────────────────────────────
  // CHAT/STREAMING
  // ─────────────────────────────────────────────────────────────────

  async chatStreamSse(options: {
    messages: any[];
    systemPrompt?: string;
    signal?: AbortSignal;
    onToken: (token: string) => void;
    onError: (error: string) => void;
    onDone: () => void;
  }): Promise<void> {
    try {
      const prompt = this._buildChatPrompt(options.messages, options.systemPrompt);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

      const response = await fetch(`${this.baseUrl}:streamGenerateContent?key=${this.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          systemInstruction: options.systemPrompt || this._buildDefaultSystemPrompt(),
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const error = await response.text();
        throw new HttpException(
          `Gemini API error: ${error}`,
          HttpStatus.BAD_GATEWAY,
        );
      }

      if (!response.body) {
        throw new Error('No response body from Gemini');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          options.onDone();
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        let lineIndex: number;

        while ((lineIndex = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, lineIndex).trim();
          buffer = buffer.slice(lineIndex + 1);

          if (!line.startsWith('data:')) continue;

          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            const content = parsed?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
            if (content) {
              options.onToken(content);
            }
          } catch {
            // Ignore partial JSON
          }
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        options.onError('Request timeout');
      } else {
        options.onError(error.message || 'Streaming failed');
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // HELPER METHODS
  // ─────────────────────────────────────────────────────────────────

  private _buildDirectQuizPrompt(options: {
    subject: string;
    chapter?: string;
    topic: string;
    difficulty: string;
    questionCount: number;
  }): string {
    return `Generate ${options.questionCount} ${options.difficulty} multiple-choice questions about:
Subject: ${options.subject}
${options.chapter ? `Chapter: ${options.chapter}` : ''}
Topic: ${options.topic}

For each question, provide:
{
  "question": "...",
  "options": ["A", "B", "C", "D"],
  "correctIndex": 0,
  "explanation": "...",
  "difficulty": "${options.difficulty}",
  "topic": "${options.topic}"
}

Return as JSON array. No markdown, just valid JSON.`;
  }

  private _buildKBQuizPrompt(options: {
    kbContent: string;
    selectedTopics?: string[];
    difficulty: string;
    questionCount: number;
  }): string {
    return `Based on this knowledge base content, generate ${options.questionCount} ${options.difficulty} questions:

${options.kbContent.slice(0, 5000)}  // Limit to 5K chars

${options.selectedTopics?.length ? `Focus on these topics: ${options.selectedTopics.join(', ')}` : ''}

Return as JSON array with structure:
{
  "question": "...",
  "options": ["A", "B", "C", "D"],
  "correctIndex": 0,
  "explanation": "..."
}`;
  }

  private _buildStrictQuizPrompt(options: {
    moduleContext: string;
    selectedTopics?: string[];
    difficulty: string;
    questionCount: number;
  }): string {
    return `Generate ${options.questionCount} ${options.difficulty} assessment questions strictly from:

${options.moduleContext}

${options.selectedTopics?.length ? `Topics: ${options.selectedTopics.join(', ')}` : ''}

Requirements:
- Must be verifiable from provided content
- No speculative questions
- Clear correct answer

JSON format:
{ "question": "...", "options": [...], "correctIndex": 0, "explanation": "..." }`;
  }

  private _buildChatPrompt(messages: any[], customSystemPrompt?: string): string {
    const msgText = messages
      .map((m: any) => `${m.role}: ${m.content}`)
      .join('\n');
    return msgText;
  }

  private _buildDefaultSystemPrompt(): string {
    return `You are an AI tutor for WILP Nexus. Be clear, concise, and helpful. Use markdown and LaTeX for math.`;
  }

  private async _callGeminiWithTimeout(
    prompt: string,
    timeout: number,
  ): Promise<string> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(`${this.baseUrl}:generateContent?key=${this.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gemini API returned ${response.status}`);
      }

      const data = await response.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private _parseQuizResponse(jsonStr: string): QuizQuestion[] {
    try {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = jsonStr.match(/```json\n?([\s\S]*?)\n?```/);
      const cleanJson = jsonMatch ? jsonMatch[1] : jsonStr;

      const parsed = JSON.parse(cleanJson);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch (error) {
      this.logger.warn(`Failed to parse quiz response: ${error}`);
      return [];
    }
  }

  private async _loadKBContent(ids: string[]): Promise<string> {
    if (!this.pool) return '';
    try {
      const { rows } = await this.pool.query(
        `SELECT title, parsed_content FROM knowledge_base WHERE id = ANY($1)`,
        [ids],
      );
      return rows.map((r: any) => `${r.title}:\n${r.parsed_content}`).join('\n\n');
    } catch (error) {
      this.logger.warn(`Failed to load KB content: ${error}`);
      return '';
    }
  }

  private async _loadModuleContext(modules: string[]): Promise<string> {
    if (!this.pool) return '';
    try {
      const { rows } = await this.pool.query(
        `SELECT chapter, topic, content FROM syllabus_extraction WHERE chapter = ANY($1)`,
        [modules],
      );
      return rows
        .map((r: any) => `Chapter: ${r.chapter}\nTopic: ${r.topic}\n${r.content}`)
        .join('\n\n');
    } catch (error) {
      this.logger.warn(`Failed to load module context: ${error}`);
      return '';
    }
  }

  /**
   * Clear expired cache entries
   */
  clearExpiredCache(): void {
    const now = Date.now();
    for (const [key, value] of this.requestCache.entries()) {
      if (value.expiry <= now) {
        this.requestCache.delete(key);
      }
    }
  }
}

/**
 * Type definitions
 */
export interface QuizQuestion {
  id?: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty?: string;
  topic?: string;
}
