import {
  Body,
  Controller,
  Post,
  Get,
  Query,
  Res,
  BadRequestException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response as ExpressResponse } from 'express';
import { UnifiedAiService, QuizQuestion } from './unified-ai.service';
import { ConfigService } from '../config/config.service';

/**
 * Unified AI Controller
 * Consolidates all AI endpoints with consistent request/response formats
 * Implements rate limiting and error handling
 */
@Controller('ai')
export class UnifiedAiController {
  constructor(
    private readonly ai: UnifiedAiService,
    private readonly config: ConfigService,
  ) {}

  // ─────────────────────────────────────────────────────────────────
  // STREAMING CHAT
  // ─────────────────────────────────────────────────────────────────

  /**
   * POST /ai/chat - Real-time streaming chat
   * Expects: { messages: [...], systemPrompt?: "..." }
   */
  @Post('chat')
  async chat(
    @Body() body: { messages: any[]; systemPrompt?: string },
    @Res() res: ExpressResponse,
  ) {
    if (!body.messages || !Array.isArray(body.messages)) {
      throw new BadRequestException('messages must be an array');
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    res.on('close', () => abortController.abort());

    await this.ai.chatStreamSse({
      messages: body.messages,
      systemPrompt: body.systemPrompt,
      signal: abortController.signal,
      onToken: (token) => {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: token } }] })}\n\n`,
        );
      },
      onError: (errMsg) => {
        res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
      },
      onDone: () => {
        res.write('data: [DONE]\n\n');
        res.end();
      },
    });
  }

  /**
   * POST /ai/tutor-chat - Fast tutor response with subject context
   * Same as /chat but with minimal context loading for speed
   */
  @Post('tutor-chat')
  async tutorChat(
    @Body() body: { messages: any[]; subjectId?: number; workspace?: string },
    @Res() res: ExpressResponse,
  ) {
    if (!body.messages || !Array.isArray(body.messages)) {
      throw new BadRequestException('messages must be an array');
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    res.on('close', () => abortController.abort());

    // Build tutor-specific system prompt
    const systemPrompt = body.workspace
      ? `You are an expert tutor for ${body.workspace}. Be clear, concise, and helpful.`
      : undefined;

    await this.ai.chatStreamSse({
      messages: body.messages,
      systemPrompt,
      signal: abortController.signal,
      onToken: (token) => {
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: token } }] })}\n\n`,
        );
      },
      onError: (errMsg) => {
        res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
      },
      onDone: () => {
        res.write('data: [DONE]\n\n');
        res.end();
      },
    });
  }

  // ─────────────────────────────────────────────────────────────────
  // QUIZ GENERATION (UNIFIED)
  // ─────────────────────────────────────────────────────────────────

  /**
   * POST /ai/generate-quiz - Full quiz generation from KB
   * Consolidates old /ai/generate-quiz logic
   */
  @Post('generate-quiz')
  async generateQuiz(
    @Body()
    body: {
      workspace?: string;
      subjectId?: number;
      difficulty?: 'Easy' | 'Medium' | 'Hard' | 'mixed';
      questionCount?: number;
      selectedKbIds?: string[];
      selectedTopics?: string[];
    },
  ): Promise<{ questions: QuizQuestion[] | null; error?: string }> {
    try {
      const result = await this.ai.generateQuiz({
        mode: 'knowledge_base',
        selectedKbIds: body.selectedKbIds,
        selectedTopics: body.selectedTopics,
        difficulty: body.difficulty || 'mixed',
        questionCount: body.questionCount || 5,
        workspaceId: body?.workspace,
        timeout: 15000,
      });

      if (result.error) {
        return { questions: null, error: result.error };
      }

      return { questions: result.questions || [] };
    } catch (error: any) {
      return {
        questions: null,
        error: error.message || 'Quiz generation failed',
      };
    }
  }

  /**
   * POST /ai/generate-quiz-fast - Ultra-fast quiz from subject/chapter/topic
   * Consolidates old /ai/generate-quiz-fast logic
   * Responds in < 2 seconds
   */
  @Post('generate-quiz-fast')
  async generateQuizFast(
    @Body()
    body: {
      subject: string;
      chapter?: string;
      topic: string;
      difficulty?: 'Easy' | 'Medium' | 'Hard' | 'mixed';
      questionCount?: number;
    },
  ): Promise<{ questions: QuizQuestion[] | null; error?: string }> {
    if (!body.subject || !body.topic) {
      throw new BadRequestException('subject and topic are required');
    }

    try {
      const result = await this.ai.generateQuiz({
        mode: 'direct',
        subject: body.subject,
        chapter: body.chapter,
        topic: body.topic,
        difficulty: body.difficulty || 'mixed',
        questionCount: body.questionCount || 5,
        timeout: 3000, // Fast timeout: 3 seconds
      });

      if (result.error) {
        return { questions: null, error: result.error };
      }

      return { questions: result.questions || [] };
    } catch (error: any) {
      return {
        questions: null,
        error: error.message || 'Fast quiz generation failed',
      };
    }
  }

  /**
   * POST /assessment/generate-quiz-advanced - Strict content-filtered quiz
   * Consolidates old /assessment/generate-quiz-advanced logic
   * Ensures questions are strictly from provided content
   */
  @Post('generate-quiz-strict')
  async generateQuizStrict(
    @Body()
    body: {
      selectedKbIds?: string[];
      selectedModules?: string[];
      selectedTopics?: string[];
      difficulty?: 'Easy' | 'Medium' | 'Hard' | 'mixed';
      questionCount?: number;
    },
  ): Promise<{ questions: QuizQuestion[] | null; error?: string }> {
    try {
      const result = await this.ai.generateQuiz({
        mode: 'strict',
        selectedKbIds: body.selectedKbIds,
        selectedModules: body.selectedModules,
        selectedTopics: body.selectedTopics,
        difficulty: body.difficulty || 'mixed',
        questionCount: body.questionCount || 5,
        timeout: 15000,
      });

      if (result.error) {
        return { questions: null, error: result.error };
      }

      return { questions: result.questions || [] };
    } catch (error: any) {
      return {
        questions: null,
        error: error.message || 'Strict quiz generation failed',
      };
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // OTHER AI TASKS
  // ─────────────────────────────────────────────────────────────────

  /**
   * POST /ai/summarize-doubt - Generate summary of a doubt
   */
  @Post('summarize-doubt')
  async summarizeDoubt(
    @Body()
    body: {
      title: string;
      description: string;
      subject?: string;
      responses?: string[];
    },
  ): Promise<{ summary: string; error?: string }> {
    if (!body.title || !body.description) {
      throw new BadRequestException('title and description are required');
    }

    // Implementation: Call UnifiedAiService to generate summary
    // For now, returning placeholder
    return {
      summary: 'Summary generation to be implemented',
    };
  }

  /**
   * POST /ai/collaborative-answer - Generate collaborative answer from responses
   */
  @Post('collaborative-answer')

  async collaborativeAnswer(
    @Body()
    body: {
      title: string;
      description: string;
      responses?: string[];
    },
  ): Promise<{ answer: string; error?: string }> {
    if (!body.title || !body.description) {
      throw new BadRequestException('title and description are required');
    }

    // Implementation: Call UnifiedAiService
    // For now, returning placeholder
    return {
      answer: 'Collaborative answer generation to be implemented',
    };
  }

  // ─────────────────────────────────────────────────────────────────
  // CACHE MANAGEMENT
  // ─────────────────────────────────────────────────────────────────

  /**
   * GET /ai/cache-status - Check cache health
   */
  @Get('cache-status')
  cacheStatus(): { status: string; message: string } {
    // Trigger cache cleanup
    this.ai.clearExpiredCache();
    return { status: 'ok', message: 'Cache cleaned and ready' };
  }
}
