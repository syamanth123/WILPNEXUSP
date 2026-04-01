import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import type { Response as ExpressResponse } from "express";
import { AiService } from "./ai.service";
import { RagRetrievalService, RetrievedChunk } from "./rag-retrieval.service";
import { TutorAnswerMode, TutorPromptBuilderService } from "./tutor-prompt-builder.service";
import { N8nService } from "../n8n/n8n.service";
import { GeminiService } from "./gemini.service";
import { TutorChatDto } from "./dto/tutor-chat.dto";
@Controller("ai")
export class AiController {
  private readonly ragRetrievalTimeoutMs = 900;

  private readonly defaultTutorErrorMessage =
    'AI Tutor is temporarily unavailable. You can post this question as a doubt for faculty support.';

  constructor(
    private readonly ai: AiService,
    private readonly geminiService: GeminiService,
    private readonly n8nService: N8nService,
    private readonly ragRetrievalService: RagRetrievalService,
    private readonly tutorPromptBuilder: TutorPromptBuilderService
  ) {}

  private classifyTutorAnswerMode(chunks: RetrievedChunk[]): {
    answerMode: TutorAnswerMode;
    contextualChunks: RetrievedChunk[];
  } {
    if (!chunks || chunks.length === 0) {
      return { answerMode: "general", contextualChunks: [] };
    }

    const sorted = [...chunks].sort((a, b) => {
      const scoreB = Number(b.combinedScore ?? b.relevanceScore ?? 0);
      const scoreA = Number(a.combinedScore ?? a.relevanceScore ?? 0);
      return scoreB - scoreA;
    });

    const strong = sorted.filter(
      (chunk) => chunk.relevanceStatus === "high" || Number(chunk.relevanceScore || 0) >= 70,
    );

    const partial = sorted.filter(
      (chunk) =>
        chunk.relevanceStatus === "high"
        || chunk.relevanceStatus === "partial"
        || Number(chunk.relevanceScore || 0) >= 40,
    );

    if (strong.length >= 2 || (strong.length >= 1 && partial.length >= 3)) {
      return {
        answerMode: "grounded",
        contextualChunks: strong.slice(0, 5),
      };
    }

    if (partial.length > 0) {
      return {
        answerMode: "hybrid",
        contextualChunks: partial.slice(0, 4),
      };
    }

    return { answerMode: "general", contextualChunks: [] };
  }

  private async retrieveChunksWithTimeout(params: {
    query: string;
    subjectId?: number;
    workspace?: string;
    chapterId?: string;
    subtopicId?: string;
    selectedFileIds?: string[];
    topK?: number;
  }): Promise<RetrievedChunk[]> {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<RetrievedChunk[]>((_, reject) => {
      timeoutHandle = setTimeout(
        () => reject(new Error(`RAG retrieval timeout after ${this.ragRetrievalTimeoutMs}ms`)),
        this.ragRetrievalTimeoutMs,
      );
    });

    try {
      return await Promise.race([
        this.ragRetrievalService.retrieveChunks(params),
        timeoutPromise,
      ]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  private sanitizeTutorMessages(input: unknown): Array<{ role: "user" | "assistant" | "system"; content: string }> {
    if (!Array.isArray(input)) return [];

    const sanitized: Array<{ role: "user" | "assistant" | "system"; content: string }> = [];
    const recentMessages = input.slice(-30);

    for (const message of recentMessages) {
      const rawRole = String((message as any)?.role || "").trim().toLowerCase();
      const content = String((message as any)?.content || "").trim();
      if (!content) continue;

      const role: "user" | "assistant" | "system" =
        rawRole === "assistant" || rawRole === "system" ? rawRole : "user";

      const previous = sanitized[sanitized.length - 1];
      if (previous && previous.role === role && previous.content === content) {
        continue;
      }

      sanitized.push({ role, content });
    }

    return sanitized;
  }

  private parseOptionalSubjectId(value: unknown): number | undefined {
    if (value === undefined || value === null) return undefined;
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  private normalizeTopK(value: unknown, fallback = 8): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(1, Math.min(20, Math.floor(parsed)));
  }

  private normalizeSelectedFileIds(value: unknown): string[] {
    if (!Array.isArray(value)) return [];

    return Array.from(
      new Set(
        value
          .map((id) => String(id || "").trim())
          .filter((id) => id.length > 0),
      ),
    ).slice(0, 50);
  }

  private normalizeRetrievalMode(value: unknown): "general" | "knowledge-base" | "" {
    const mode = String(value || "").trim().toLowerCase();
    if (mode === "general" || mode === "knowledge-base") return mode;
    return "";
  }

  private extractLastUserQuery(messages: Array<{ role?: string; content?: string }>): string {
    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => String(message?.role || '').toLowerCase() === 'user');
    return String(lastUserMessage?.content || '').trim();
  }

  private extractSourceLabels(chunks: RetrievedChunk[]): string[] {
    return Array.from(
      new Set(
        (chunks || [])
          .map((chunk) => String(chunk.fileName || chunk.title || '').trim())
          .filter((label) => label.length > 0),
      ),
    );
  }

  private writeSseEvent(res: ExpressResponse, data: Record<string, unknown>): void {
    if (this.isResponseClosed(res)) return;

    try {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Ignore write-after-close races.
    }
  }

  private writeSseToken(res: ExpressResponse, token: string): void {
    this.writeSseEvent(res, { choices: [{ delta: { content: token } }] });
  }

  private endSse(res: ExpressResponse): void {
    if (this.isResponseClosed(res)) return;

    try {
      res.write('data: [DONE]\n\n');
      res.end();
    } catch {
      // Ignore end-after-close races.
    }
  }

  private isResponseClosed(res: ExpressResponse): boolean {
    return Boolean((res as any)?.writableEnded || (res as any)?.destroyed || (res as any)?.finished);
  }

  private parsePositiveInt(value: unknown): number | undefined {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
    return parsed;
  }

  private buildTutorMetadata(input: {
    flow: 'general-answer' | 'knowledge-base-grounded-answer';
    answerMode: 'general' | 'grounded' | 'hybrid';
    messageType: 'assistant_general' | 'assistant_kb';
    provider: 'n8n' | 'internal' | 'fallback';
    suggestedNextStep?: string | null;
    canCreateDoubt?: boolean;
    noMatch?: boolean;
    sources?: string[];
  }): Record<string, unknown> {
    const metadata: Record<string, unknown> = {
      flow: input.flow,
      answerMode: input.answerMode,
      messageType: input.messageType,
      provider: input.provider,
      suggestedNextStep: input.suggestedNextStep ?? null,
      canCreateDoubt: Boolean(input.canCreateDoubt),
      noMatch: Boolean(input.noMatch),
    };

    const uniqueSources = Array.from(
      new Set(
        (Array.isArray(input.sources) ? input.sources : [])
          .map((source) => String(source || '').trim())
          .filter((source) => source.length > 0),
      ),
    );

    if (uniqueSources.length > 0) {
      metadata.sources = uniqueSources;
    }

    return metadata;
  }

  @Get("search")
  async search(@Query("q") q: string) {
    if (!q || q.length < 3) return { doubts: [], kb: [] };
    const results = await this.ai.fastSearch(q);
    return results;
  }

  /**
   * ✅ Streaming chat for Copilot (SSE)
   * Frontend expects:
   *   data: { choices: [ { delta: { content: "..." } } ] }
   * end:
   *   data: [DONE]
   */
  @Post("chat")
  async chat(
    @Body() body: { messages: any; systemPrompt?: string; searchContext?: any },
    @Res() res: ExpressResponse,
  ) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on("close", () => abortController.abort());

    // Generate context-aware prompt if searchContext exists
    let systemPrompt = body.systemPrompt;
    
    // Check if we have valid search context (object with doubts/kb arrays)
    if (body.searchContext && (body.searchContext.doubts?.length > 0 || body.searchContext.kb?.length > 0)) {
      const contextPrompt = await this.ai.buildSearchContext(body.messages, body.searchContext);
      if (contextPrompt) {
        systemPrompt = contextPrompt;
      }
    }

    await this.ai.chatStreamSse({
      messages: body?.messages,
      systemPrompt: systemPrompt,
      signal: abortController.signal,
      onToken: (token) => {
        this.writeSseToken(res, token);
      },
      onError: (errMsg) => {
        this.writeSseEvent(res, { error: errMsg });
      },
      onDone: () => {
        this.endSse(res);
      },
    });
  }

  /**
   * AI Tutor chat
   * - Default: general/global answer first
   * - Explicit mode: knowledge-base retrieval with grounded answer + references
   */
  @Post("tutor-chat")
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async tutorChat(
    @Body() body: TutorChatDto,
    @Res() res: ExpressResponse,
  ) {
    const requestedKbMode = this.normalizeRetrievalMode((body as any)?.retrievalMode) === "knowledge-base";
    const requestedKbFlags = requestedKbMode || (body as any)?.searchInFiles === true || (body as any)?.includeReferences === true;

    if (requestedKbFlags) {
      console.warn("[tutorChat] Ignoring KB flags on /ai/tutor-chat; KB is explicit-only via /ai/tutor-kb-search", {
        retrievalMode: (body as any)?.retrievalMode,
        searchInFiles: (body as any)?.searchInFiles,
        includeReferences: (body as any)?.includeReferences,
      });
    }

    return this.handleTutorChat(
      {
        ...body,
        retrievalMode: "general",
        searchInFiles: false,
        includeReferences: false,
      },
      res,
      false,
    );
  }

  /**
   * Explicit knowledge-base answer flow.
   * This endpoint is only intended to be called from user-triggered KB actions.
   */
  @Post("tutor-kb-search")
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async tutorKnowledgeBaseSearch(
    @Body() body: TutorChatDto,
    @Res() res: ExpressResponse,
  ) {
    return this.handleTutorChat(
      {
        ...body,
        retrievalMode: 'knowledge-base',
        searchInFiles: true,
        includeReferences: true,
      },
      res,
      true,
    );
  }

  private async handleTutorChat(
    body: TutorChatDto,
    res: ExpressResponse,
    forceKnowledgeBase: boolean,
  ) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on("close", () => abortController.abort());
    const safeMode = typeof body?.mode === "string" ? body.mode : undefined;

    let finalized = false;
    const finalize = () => {
      if (finalized) return;
      finalized = true;
      this.endSse(res);
    };

    try {
      const safeMessages = this.sanitizeTutorMessages(body?.messages);
      const query = this.extractLastUserQuery(safeMessages);

      if (!query) {
        this.writeSseEvent(
          res,
          this.buildTutorMetadata({
            flow: 'general-answer',
            answerMode: 'general',
            messageType: 'assistant_general',
            provider: 'fallback',
            noMatch: false,
            canCreateDoubt: false,
            suggestedNextStep: 'search_knowledge_base',
          }),
        );
        this.writeSseToken(res, 'Please ask a question so I can help you.');
        finalize();
        return;
      }

      const selectedFileIds = this.normalizeSelectedFileIds(body?.selectedFileIds);
      const parsedSubjectId = this.parseOptionalSubjectId(body?.subjectId);
      const safeMetadata = body?.metadata && typeof body.metadata === "object" ? body.metadata : undefined;

      const preferN8n = body.preferN8n !== false;
      const topK = this.normalizeTopK((body as any).topK, 8);

      // Phase 1 contract:
      // - /ai/tutor-chat is always general-first and never auto-triggers KB retrieval.
      // - /ai/tutor-kb-search is the only KB-triggered route.
      const useKnowledgeBase = forceKnowledgeBase;

      const flowName = useKnowledgeBase ? 'knowledge-base-grounded-answer' : 'general-answer';

      if (preferN8n && !useKnowledgeBase) {
        try {
          const n8nGeneralFlow = await this.n8nService.orchestrateGeneralAnswer({
              query,
              context: safeMessages,
              metadata: safeMetadata,
            });

          const n8nGeneral = n8nGeneralFlow.ok ? n8nGeneralFlow.data : null;

          if (n8nGeneral?.ok && n8nGeneral.content.trim().length > 0) {
            this.writeSseEvent(
              res,
              this.buildTutorMetadata({
                flow: 'general-answer',
                answerMode: n8nGeneral.answerMode,
                messageType: 'assistant_general',
                provider: 'n8n',
                suggestedNextStep: 'search_knowledge_base',
                noMatch: false,
                canCreateDoubt: false,
                sources: n8nGeneral.sources,
              }),
            );

            this.writeSseToken(res, n8nGeneral.content.trim());
            finalize();
            return;
          }
        } catch (n8nError) {
          console.warn('[tutorChat] N8N general orchestration failed, falling back to internal model', n8nError);
        }
      }

      if (useKnowledgeBase) {
        let retrievedChunks: RetrievedChunk[] = [];
        try {
          retrievedChunks = await this.retrieveChunksWithTimeout({
            query,
            subjectId: parsedSubjectId,
            chapterId: body.chapterId,
            subtopicId: body.subtopicId,
            selectedFileIds,
            topK,
          });
        } catch (retrievalError) {
          console.warn('[tutorChat] KB retrieval failed, returning no-match fallback', retrievalError);
          retrievedChunks = [];
        }

        const classification = this.classifyTutorAnswerMode(retrievedChunks);
        const answerMode = classification.answerMode;
        const contextualChunks = classification.contextualChunks;
        const uniqueSources = this.extractSourceLabels(contextualChunks);

        if (contextualChunks.length === 0 || uniqueSources.length === 0) {
          this.writeSseEvent(
            res,
            this.buildTutorMetadata({
              flow: 'knowledge-base-grounded-answer',
              answerMode: 'general',
                messageType: 'assistant_kb',
              provider: 'fallback',
              suggestedNextStep: null,
              noMatch: true,
              canCreateDoubt: true,
            }),
          );

          this.writeSseToken(
            res,
            "I couldn't find reliable matching support in the available knowledge-base files for this question. You can post this as a doubt so faculty can respond directly.",
          );
          finalize();
          return;
        }

        if (preferN8n) {
          try {
            const n8nResultFlow = await this.n8nService.orchestrateKnowledgeBaseAnswer({
              query,
              context: safeMessages,
              subjectId: parsedSubjectId,
              chapterId: body.chapterId,
              subtopicId: body.subtopicId,
              selectedFileIds,
              metadata: safeMetadata,
              retrievedChunks: contextualChunks,
              sources: uniqueSources,
            });

            const n8nResult = n8nResultFlow.ok ? n8nResultFlow.data : null;

            if (n8nResult?.ok && n8nResult.content.trim().length > 0) {
              const n8nSources = Array.isArray(n8nResult.sources) ? n8nResult.sources : [];
              const mergedSources = n8nSources.length > 0 ? n8nSources : uniqueSources;
              const noMatch = Boolean(n8nResult.noMatch || mergedSources.length === 0);
              this.writeSseEvent(
                res,
                this.buildTutorMetadata({
                  flow: 'knowledge-base-grounded-answer',
                  answerMode: n8nResult.answerMode,
                  messageType: 'assistant_kb',
                  provider: 'n8n',
                  suggestedNextStep: null,
                  noMatch,
                  canCreateDoubt: noMatch,
                  sources: mergedSources,
                }),
              );

              this.writeSseToken(res, n8nResult.content.trim());
              finalize();
              return;
            }
          } catch (n8nError) {
            console.warn('[tutorChat] N8N knowledge-base orchestration failed, falling back to internal model', n8nError);
          }
        }

        const systemPrompt = this.tutorPromptBuilder.buildTutorPrompt({
          chunks: contextualChunks,
          answerMode,
          mode: safeMode,
          userQuery: query,
        });

        this.writeSseEvent(
          res,
          this.buildTutorMetadata({
            flow: 'knowledge-base-grounded-answer',
            answerMode,
            messageType: 'assistant_kb',
            provider: 'internal',
            suggestedNextStep: null,
            noMatch: false,
            canCreateDoubt: false,
            sources: uniqueSources,
          }),
        );

        let emittedToken = false;
        await this.ai.chatStreamSse({
          messages: safeMessages,
          systemPrompt,
          modelPreference: 'complex',
          signal: abortController.signal,
          onToken: (token) => {
            emittedToken = true;
            this.writeSseToken(res, token);
          },
          onError: (errMsg) => {
            if (!emittedToken) {
              this.writeSseToken(
                res,
                'Knowledge-base retrieval was attempted, but I could not produce a grounded response right now. Please try again or post as a doubt.',
              );
            }
            this.writeSseEvent(res, { error: errMsg });
          },
          onDone: () => {
            if (!emittedToken) {
              this.writeSseToken(
                res,
                'Knowledge-base retrieval completed but returned no answer text. Please try again or post as a doubt.',
              );
            }
            finalize();
          },
        });

        return;
      }

      const systemPrompt = this.tutorPromptBuilder.buildTutorPrompt({
        chunks: [],
        answerMode: 'general',
        mode: safeMode,
        userQuery: query,
      });

      this.writeSseEvent(res, {
        ...this.buildTutorMetadata({
          flow: flowName,
          answerMode: 'general',
          messageType: 'assistant_general',
          provider: 'internal',
          suggestedNextStep: 'search_knowledge_base',
          noMatch: false,
          canCreateDoubt: false,
        }),
      });

      let emittedToken = false;
      await this.ai.chatStreamSse({
        messages: safeMessages,
        systemPrompt,
        modelPreference: 'fast',
        signal: abortController.signal,
        onToken: (token) => {
          emittedToken = true;
          this.writeSseToken(res, token);
        },
        onError: (errMsg) => {
          if (!emittedToken) {
            this.writeSseToken(
              res,
              'I could not complete the general AI response right now. Please try again in a moment.',
            );
          }
          this.writeSseEvent(res, { error: errMsg });
        },
        onDone: () => {
          if (!emittedToken) {
            this.writeSseToken(
              res,
              'I am ready to help, but no answer text was produced. Please rephrase and try again.',
            );
          }
          finalize();
        },
      });
    } catch (error: any) {
      console.error('[tutorChat] Error:', error);
      this.writeSseEvent(res, {
        ...this.buildTutorMetadata({
          flow: 'general-answer',
          answerMode: 'general',
          messageType: forceKnowledgeBase ? 'assistant_kb' : 'assistant_general',
          provider: 'fallback',
          noMatch: false,
          canCreateDoubt: true,
          suggestedNextStep: 'post_as_doubt',
        }),
      });
      this.writeSseToken(
        res,
        this.defaultTutorErrorMessage,
      );
      this.writeSseEvent(res, { error: error?.message || 'Internal server error' });
      finalize();
    }
  }



  /**
   * ⚡ FAST DOUBT SEARCH FOR AI TUTOR
   * Search-first endpoint returning minimal fields for instant rendering
   * Returns top matching doubts rankerd by relevance
   */
  @Get("tutor-search")
  async tutorSearch(
    @Query("q") query?: string,
    @Query("subjectId") subjectId?: string,
    @Query("limit") limit?: string,
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const q = String(query || '').trim();
    if (!q || q.length < 2) {
      res?.status(HttpStatus.BAD_REQUEST);
      return {
        query: q,
        results: [],
        count: 0,
        error: "Query too short (minimum 2 characters)",
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const parsedSubjectId = this.parseOptionalSubjectId(subjectId);
      const parsedLimit = this.normalizeTopK(limit, 10);
      const results = await this.ai.searchDoubtsForTutor(
        q,
        parsedSubjectId,
        parsedLimit,
      );

      res?.status(HttpStatus.OK);

      return {
        query: q,
        results,
        count: results.length,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return {
        query: q,
        results: [],
        count: 0,
        error: error?.message || "Unable to complete tutor search",
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * ⚡ GENERATE AI ANSWER BASED ON SEARCH RESULTS
   * Optional endpoint for AI response generation
   * Send search results and get AI explanation
   */
  @Post("tutor-answer")
  async tutorAnswer(
    @Body()
    body: {
      query: string;
      searchResults?: any[];
      subjectId?: number;
      subjectName?: string;
    },
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const q = String(body?.query || '').trim();
    if (!q || q.length < 2) {
      res?.status(HttpStatus.BAD_REQUEST);
      return {
        query: q,
        answer: "",
        error: "Query too short",
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const safeSearchResults = Array.isArray(body?.searchResults) ? body.searchResults : [];
      const answer = await this.ai.generateTutorAnswer(
        q,
        safeSearchResults,
        body?.subjectName,
      );

      res?.status(HttpStatus.OK);

      return {
        query: q,
        answer,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return {
        query: q,
        answer: "",
        error: error?.message || "Unable to generate tutor answer",
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * ✅ Get tutor context info (subjects list, context stats)
   */

  @Get("tutor-context")
  async tutorContext(
    @Query("subjectId") subjectId?: string,
    @Query("workspace") workspace?: string,
  ) {
    const ctx = await this.ai.getTutorContext(
      subjectId ? Number(subjectId) : undefined,
      workspace,
    );
    return {
      subjects: ctx.subjects,
      doubtsCount: ctx.doubtsCount,
      resourcesCount: ctx.resourcesCount,
    };
  }

  /**
   * ✅ Get full DB context snapshot for AI (platform stats, subjects, KB summary)
   */
  @Get("db-context")
  async dbContext() {
    const [stats, subjects] = await Promise.all([
      this.ai.loadPlatformStats(),
      this.ai.loadSubjects(),
    ]);
    return { stats, subjects };
  }

  /**
   * ✅ used by GenerativeAISummary.tsx
   */
  @Post("summarize-doubt")
  async summarizeDoubt(
    @Body()
    body: {
      title: string;
      description: string;
      subject?: string;
      category?: string;
      responses?: string[];
      preferN8n?: boolean;
      metadata?: Record<string, unknown>;
    },
  ) {
    const preferN8n = body?.preferN8n !== false;

    if (preferN8n) {
      const n8nResult = await this.n8nService.orchestrateDoubtHelperSummary({
        title: body.title,
        description: body.description,
        subject: body.subject,
        category: body.category,
        responses: body.responses,
        metadata: body.metadata,
      });

      if (n8nResult.ok && n8nResult.data?.summary) {
        return {
          summary: n8nResult.data.summary,
          source: 'n8n',
          flow: n8nResult.flow,
        };
      }
    }

    const fallback = await this.ai.summarizeDoubt(body);
    return {
      ...fallback,
      source: 'internal',
      flow: 'doubt-helper',
    };
  }

  /**
   * ✅ used for collaborative answer generation
   */
  @Post("collaborative-answer")
  async collaborativeAnswer(
    @Body()
    body: { title: string; description: string; subject?: string; category?: string; responses?: string[] },
  ) {
    return this.ai.collaborativeAnswer(body);
  }

  /**
   * ✅ Generate quiz from knowledge base resources (KB-only, no upload)
   */
  @Post("generate-quiz")
  async generateQuiz(
    @Body()
    body: {
      workspace: string;
      subjectId?: number;
      difficulty?: string;
      questionCount?: number;
      topics?: string[];
      selectedKbIds?: string[];
      selectedTopics?: string[];
      resources?: { content: string; type: string; name: string }[];
    },
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const workspace = String(body?.workspace || "").trim();
    if (!workspace) {
      res?.status(HttpStatus.BAD_REQUEST);
      return {
        success: false,
        questions: [],
        error: "workspace is required",
      };
    }

    const safeBody = {
      ...body,
      workspace,
      difficulty: String(body?.difficulty || "intermediate").trim() || "intermediate",
      questionCount: Math.max(3, Math.min(Number(body?.questionCount || 5), 20)),
      selectedKbIds: Array.isArray(body?.selectedKbIds)
        ? Array.from(new Set(body.selectedKbIds.map((id) => String(id || "").trim()).filter((id) => id.length > 0)))
        : undefined,
      selectedTopics: Array.isArray(body?.selectedTopics)
        ? Array.from(new Set(body.selectedTopics.map((topic) => String(topic || "").trim()).filter((topic) => topic.length > 0)))
        : undefined,
      topics: Array.isArray(body?.topics)
        ? Array.from(new Set(body.topics.map((topic) => String(topic || "").trim()).filter((topic) => topic.length > 0)))
        : undefined,
    };

    try {
      // Timeout after 15 seconds to prevent hanging requests
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Quiz generation timeout")), 15000)
      );

      const result = await Promise.race([this.ai.generateQuiz(safeBody), timeoutPromise]) as any;
      const questions = Array.isArray(result?.questions) ? result.questions : [];

      if (questions.length === 0) {
        res?.status(HttpStatus.BAD_REQUEST);
        return {
          success: false,
          questions: [],
          error: "No KB-grounded questions could be generated for the selected configuration",
        };
      }

      res?.status(HttpStatus.OK);
      return {
        ...result,
        success: true,
      };
    } catch (error: any) {
      console.warn("Failed to generate KB-grounded quiz:", error?.message || error);
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return {
        success: false,
        questions: [],
        error: error?.message || "KB-grounded quiz generation failed",
      };
    }
  }

  /**
   * ⚡ FAST QUIZ GENERATION - responds in < 2 seconds
   * Direct generation from Subject > Chapter > Topic (no KB loading)
   * Perfect for presentations and quick assessments
   */
  @Post("generate-quiz-fast")
  async generateQuizFast(
    @Body()
    body: {
      subject: string;
      chapter?: string;
      topic: string;
      difficulty?: string;
      questionCount?: number;
    },
  ) {
    return this.ai.generateQuizFast(body);
  }

  /**
   * ✅ Extract text from uploaded files (PDF, txt, md) for quiz generation
   */
  @Post("extract-text")
  @UseInterceptors(FilesInterceptor("files", 10))
  async extractText(@UploadedFiles() files: Express.Multer.File[]) {
    return this.ai.extractTextFromFiles(files || []);
  }

  /**
   * ✅ Transcribe a video from the knowledge base by its file URL
   */
  @Post("transcribe-video")
  async transcribeVideo(
    @Body() body: { fileUrl: string; knowledgeBaseId?: string },
  ) {
    const fileUrl = String(body?.fileUrl || "").trim();
    if (!fileUrl) return { transcript: "", error: "fileUrl is required" };

    const { join } = await import("path");
    const absPath = join(process.cwd(), fileUrl);

    const transcript = await this.ai.transcribeVideo(absPath);
    return { transcript };
  }

  // ─── Chat History Persistence ───

  /** List all chat sessions for a user */
  @Get("chat-sessions")
  async listSessions(
    @Query("userId") userId: string,
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const safeUserId = String(userId || '').trim();
    if (!safeUserId) {
      res?.status(HttpStatus.BAD_REQUEST);
      return [];
    }

    try {
      const sessions = await this.ai.listChatSessions(safeUserId);
      res?.status(HttpStatus.OK);
      return sessions;
    } catch {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return [];
    }
  }

  /** Get messages for a session */
  @Get("chat-sessions/:id/messages")
  async getSessionMessages(
    @Param("id") id: string,
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const sessionId = this.parsePositiveInt(id);
    if (!sessionId) {
      res?.status(HttpStatus.BAD_REQUEST);
      return [];
    }

    try {
      const messages = await this.ai.getChatMessages(sessionId);
      res?.status(HttpStatus.OK);
      return messages;
    } catch {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return [];
    }
  }

  /** Create a new chat session and save its messages */
  @Post("chat-sessions")
  async createSession(
    @Body() body: {
      userId: string;
      title: string;
      subjectId?: number;
      subjectName?: string;
      messages: { sender: string; content: string }[];
    },
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const userId = String(body?.userId || '').trim();
    if (!userId) {
      res?.status(HttpStatus.BAD_REQUEST);
      return { error: 'userId is required' };
    }

    const title = String(body?.title || 'New chat').trim() || 'New chat';
    const messages = Array.isArray(body?.messages) ? body.messages : [];

    try {
      const session = await this.ai.createChatSession({
        userId,
        title,
        subjectId: body?.subjectId,
        subjectName: body?.subjectName,
        messages,
      });
      res?.status(HttpStatus.OK);
      return session;
    } catch (error: any) {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return { error: error?.message || 'Unable to create chat session' };
    }
  }

  /** Delete a chat session */
  @Delete("chat-sessions/:id")
  async deleteSession(
    @Param("id") id: string,
    @Res({ passthrough: true }) res?: ExpressResponse,
  ) {
    const sessionId = this.parsePositiveInt(id);
    if (!sessionId) {
      res?.status(HttpStatus.BAD_REQUEST);
      return { ok: false, error: 'Invalid session id' };
    }

    try {
      const result = await this.ai.deleteChatSession(sessionId);
      res?.status(result?.ok ? HttpStatus.OK : HttpStatus.BAD_REQUEST);
      return result;
    } catch (error: any) {
      res?.status(HttpStatus.INTERNAL_SERVER_ERROR);
      return { ok: false, error: error?.message || 'Unable to delete chat session' };
    }
  }

  /**
   * ✅ Get all knowledge base items with parsed content (for AI context brainfeed)
   * Returns all knowledge base resources to feed into AI
   */
  @Get("knowledge-base-all")
  async getAllKnowledgeBase(@Query("workspace") workspace?: string) {
    return this.ai.loadKnowledgeBaseDeep(workspace);
  }

  /**
   * ✅ Get knowledge base parsing progress for workspace
   * Shows how many items are parsed, pending, or failed
   */
  @Get("knowledge-base-status")
  async getKbStatus(@Query("workspace") workspace?: string) {
    if (!this.ai['pool']) return { error: "No database connection" };
    
    let sql = `SELECT file_type, parse_status, COUNT(*) as count FROM knowledge_base`;
    const params: any[] = [];
    if (workspace) {
      sql += ` WHERE LOWER(workspace) = LOWER($1)`;
      params.push(workspace);
    }
    sql += ` GROUP BY file_type, parse_status ORDER BY file_type, parse_status`;
    
    const { rows } = await this.ai['pool'].query(sql, params);
    
    const stats: Record<string, any> = {};
    let totalCompleted = 0, totalPending = 0, totalFailed = 0;
    
    for (const row of rows) {
      if (!stats[row.file_type]) {
        stats[row.file_type] = { completed: 0, pending: 0, failed: 0 };
      }
      const count = parseInt(row.count);
      if (row.parse_status === 'completed' || row.parse_status === 'cached') {
        stats[row.file_type].completed += count;
        totalCompleted += count;
      } else if (row.parse_status === 'pending') {
        stats[row.file_type].pending += count;
        totalPending += count;
      } else if (row.parse_status === 'failed') {
        stats[row.file_type].failed += count;
        totalFailed += count;
      }
    }
    
    return {
      workspace: workspace || 'all',
      byFileType: stats,
      summary: {
        completed: totalCompleted,
        pending: totalPending,
        failed: totalFailed,
        total: totalCompleted + totalPending + totalFailed,
        readyPercent: totalCompleted + totalPending + totalFailed > 0 
          ? Math.round((totalCompleted * 100) / (totalCompleted + totalPending + totalFailed)) 
          : 0
      }
    };
  }
}





