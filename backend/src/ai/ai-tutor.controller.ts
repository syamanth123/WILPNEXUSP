import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Body,
} from "@nestjs/common";
import { GeminiService } from "./gemini.service";
import { N8nService } from "../n8n/n8n.service";
import { RagRetrievalService, RetrievedChunk } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";

type AskGeneralBody = {
  query?: string;
};

type SearchKnowledgeBaseBody = {
  query?: string;
  subjectId?: number;
  chapterId?: string;
  subtopicId?: string;
  selectedFileIds?: string[];
  context?: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  metadata?: Record<string, unknown>;
};

type KnowledgeBaseReference = {
  fileName: string;
  snippet?: string;
  summary?: string;
  section?: string;
  page?: number;
  relevance?: number;
  confidenceLabel?: "high" | "medium" | "low";
  sourceLabel?: string;
  fileType?: string;
  workspace?: string;
  kbId?: string;
  chunkIndex?: number;
};

type KnowledgeBaseFileMetadata = {
  fileName: string;
  fileType?: string;
  workspace?: string;
  kbId?: string;
};

const GENERAL_ANSWER_FALLBACK =
  "I could not generate a full answer right now. Please try again in a few seconds.";

const KNOWLEDGE_BASE_ANSWER_FALLBACK =
  "I could not find reliable matching support in the available knowledge-base files for this question. You can post this as a doubt for faculty support.";

const RAG_RETRIEVAL_TIMEOUT_MS = 2600;

@Controller("ai-tutor")
export class AiTutorController {
  private readonly logger = new Logger(AiTutorController.name);

  constructor(
    private readonly geminiService: GeminiService,
    private readonly n8nService: N8nService,
    private readonly ragRetrievalService: RagRetrievalService,
    private readonly tutorPromptBuilder: TutorPromptBuilderService,
  ) {}

  private confidenceFromRelevance(relevance?: number): "high" | "medium" | "low" {
    const score = Number(relevance || 0);
    if (score >= 75) return "high";
    if (score >= 45) return "medium";
    return "low";
  }

  private mapRetrievedChunksToReferences(chunks: RetrievedChunk[]): KnowledgeBaseReference[] {
    const rows = (Array.isArray(chunks) ? chunks : [])
      .map((chunk) => {
        const fileName = String(chunk.fileName || chunk.title || "").trim();
        if (!fileName) return null;

        const snippet = String(chunk.content || "").trim().slice(0, 320) || undefined;
        const section = String(chunk.metadata?.section || chunk.metadata?.chapter || "").trim() || undefined;
        const pageRaw = Number(chunk.metadata?.page || chunk.metadata?.pageNumber);
        const page = Number.isFinite(pageRaw) ? pageRaw : undefined;
        const relevance = Number.isFinite(Number(chunk.relevanceScore)) ? Number(chunk.relevanceScore) : undefined;

        return {
          fileName,
          snippet,
          summary: snippet,
          section,
          page,
          relevance,
          confidenceLabel: this.confidenceFromRelevance(relevance),
          sourceLabel: "rag-retrieval",
          fileType: String(chunk.metadata?.fileType || "").trim() || undefined,
          workspace: String(chunk.metadata?.workspace || "").trim() || undefined,
          kbId: String(chunk.kbId || "").trim() || undefined,
          chunkIndex: Number.isFinite(Number(chunk.chunkIndex)) ? Number(chunk.chunkIndex) : undefined,
        } as KnowledgeBaseReference;
      })
      .filter((row): row is KnowledgeBaseReference => row !== null);

    const dedup = new Map<string, KnowledgeBaseReference>();
    for (const row of rows) {
      const key = `${row.fileName}::${row.section || ""}::${row.page || ""}::${row.snippet || ""}`;
      if (!dedup.has(key)) dedup.set(key, row);
    }

    return [...dedup.values()];
  }

  private mergeReferences(
    primary: KnowledgeBaseReference[],
    fallback: KnowledgeBaseReference[],
  ): KnowledgeBaseReference[] {
    const dedup = new Map<string, KnowledgeBaseReference>();
    for (const row of [...primary, ...fallback]) {
      const key = `${row.fileName}::${row.section || ""}::${row.page || ""}::${row.snippet || ""}`;
      if (!dedup.has(key)) dedup.set(key, row);
    }
    return [...dedup.values()].slice(0, 24);
  }

  private async retrieveChunksWithTimeout(params: {
    query: string;
    subjectId?: number;
    chapterId?: string;
    subtopicId?: string;
    selectedFileIds?: string[];
    topK?: number;
  }): Promise<RetrievedChunk[]> {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<RetrievedChunk[]>((_, reject) => {
      timeoutHandle = setTimeout(
        () => reject(new Error(`RAG retrieval timeout after ${RAG_RETRIEVAL_TIMEOUT_MS}ms`)),
        RAG_RETRIEVAL_TIMEOUT_MS,
      );
    });

    try {
      return await Promise.race([
        this.ragRetrievalService.retrieveChunks(params),
        timeoutPromise,
      ]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  private async generateGeneralFallbackAnswer(query: string): Promise<string> {
    try {
      const answer = await this.geminiService.generateText({
        userPrompt: query,
        systemPrompt:
          "You are Nexus AI Tutor. Provide a concise, practical academic answer in markdown. If course references are unavailable, be transparent and still help clearly.",
        preference: "fast",
        allowFallback: false,
        maxOutputTokens: 560,
        timeoutMs: 6500,
      });

      return String(answer || "").trim() || GENERAL_ANSWER_FALLBACK;
    } catch {
      return GENERAL_ANSWER_FALLBACK;
    }
  }

  private topConfidenceLabel(references: KnowledgeBaseReference[]): "high" | "medium" | "low" {
    const values = references
      .map((reference) => this.confidenceFromRelevance(reference.relevance))
      .filter(Boolean);

    if (values.includes("high")) return "high";
    if (values.includes("medium")) return "medium";
    return "low";
  }

  private normalizeQuery(raw: unknown): string {
    return String(raw || "").trim();
  }

  private ensureValidQuery(query: string): void {
    if (!query) {
      throw new BadRequestException("query is required");
    }
    if (query.length < 2) {
      throw new BadRequestException("query is too short (minimum 2 characters)");
    }
    if (query.length > 4000) {
      throw new BadRequestException("query is too long (max 4000 characters)");
    }
  }

  private normalizeSelectedFileIds(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    return Array.from(
      new Set(
        raw
          .map((id) => String(id || "").trim())
          .filter((id) => id.length > 0),
      ),
    ).slice(0, 50);
  }

  private normalizeContext(
    raw: unknown,
  ): Array<{ role: "user" | "assistant" | "system"; content: string }> | undefined {
    if (!Array.isArray(raw)) return undefined;

    const cleaned = raw
      .slice(-30)
      .map((entry) => {
        const roleRaw = String((entry as any)?.role || "").trim().toLowerCase();
        const content = String((entry as any)?.content || "").trim();
        if (!content) return null;

        const role: "user" | "assistant" | "system" =
          roleRaw === "assistant" || roleRaw === "system" ? roleRaw : "user";
        return { role, content };
      })
      .filter((entry): entry is { role: "user" | "assistant" | "system"; content: string } => entry !== null);

    return cleaned.length > 0 ? cleaned : undefined;
  }

  private extractReferencesFromPayload(
    raw: unknown,
    fallbackSources: string[],
  ): KnowledgeBaseReference[] {
    const payload = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | undefined;
    const referenceInput =
      (payload?.references as unknown[])
      || (payload?.sources as unknown[])
      || ((payload?.data as Record<string, unknown> | undefined)?.references as unknown[])
      || ((payload?.data as Record<string, unknown> | undefined)?.sources as unknown[])
      || [];

    const normalizeNumber = (value: unknown): number | undefined => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : undefined;
    };

    const normalizedRows: Array<KnowledgeBaseReference | null> = referenceInput.map((item) => {
      if (typeof item === "string") {
        const fileName = item.trim();
        if (!fileName) return null;
        const reference: KnowledgeBaseReference = { fileName };
        return reference;
      }

      if (!item || typeof item !== "object") return null;
      const record = item as Record<string, unknown>;
      const fileName = String(
        record.fileName
        || record.title
        || record.name
        || record.source
        || record.id
        || "",
      ).trim();

      if (!fileName) return null;

      const rawSnippet = String(
        record.snippet
        || record.excerpt
        || record.content
        || record.text
        || ((record.metadata as Record<string, unknown> | undefined)?.snippet ?? ""),
      ).trim();

      const section = String(
        record.section
        || record.chapter
        || record.heading
        || ((record.metadata as Record<string, unknown> | undefined)?.section ?? "")
        || ((record.metadata as Record<string, unknown> | undefined)?.chapter ?? ""),
      ).trim() || undefined;

      const page = normalizeNumber(
        record.page
        || record.pageNumber
        || (record.metadata as Record<string, unknown> | undefined)?.page,
      );

      const relevance = normalizeNumber(
        record.relevance
        || record.relevanceScore
        || record.score
        || (record.metadata as Record<string, unknown> | undefined)?.relevanceScore,
      );

      const chunkIndex = normalizeNumber(
        record.chunkIndex
        || (record.metadata as Record<string, unknown> | undefined)?.chunkIndex,
      );

      const reference: KnowledgeBaseReference = {
        fileName,
        snippet: rawSnippet ? rawSnippet.slice(0, 320) : undefined,
        summary: rawSnippet ? rawSnippet.slice(0, 220) : undefined,
        section,
        page,
        relevance,
        confidenceLabel: this.confidenceFromRelevance(relevance),
        sourceLabel: String(record.sourceLabel || "knowledge-base").trim() || "knowledge-base",
        fileType: String(record.fileType || (record.metadata as Record<string, unknown> | undefined)?.fileType || "").trim() || undefined,
        workspace: String(record.workspace || (record.metadata as Record<string, unknown> | undefined)?.workspace || "").trim() || undefined,
        kbId: String(record.kbId || (record.metadata as Record<string, unknown> | undefined)?.kbId || "").trim() || undefined,
        chunkIndex,
      };

      return reference;
    });

    const normalized = normalizedRows.filter((reference): reference is KnowledgeBaseReference => reference !== null);

    if (normalized.length > 0) {
      const dedup = new Map<string, KnowledgeBaseReference>();
      for (const reference of normalized) {
        const key = `${reference.fileName}::${reference.section || ""}::${reference.page || ""}::${reference.snippet || ""}`;
        if (!dedup.has(key)) dedup.set(key, reference);
      }
      return [...dedup.values()];
    }

    return fallbackSources
      .map((source) => String(source || "").trim())
      .filter((source) => source.length > 0)
      .map((fileName) => ({
        fileName,
        sourceLabel: "knowledge-base",
        confidenceLabel: "medium",
      }));
  }

  private buildFileMetadata(references: KnowledgeBaseReference[]): KnowledgeBaseFileMetadata[] {
    const dedup = new Map<string, KnowledgeBaseFileMetadata>();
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
  }

  @Post("ask-general")
  @HttpCode(HttpStatus.OK)
  async askGeneral(@Body() body: AskGeneralBody) {
    const query = this.normalizeQuery(body?.query);
    this.ensureValidQuery(query);
    const startedAt = Date.now();
    this.logger.log(`ask-general requested queryLength=${query.length}`);

    try {
      const answer = await this.geminiService.generateText({
        userPrompt: query,
        systemPrompt:
          "You are Nexus AI Tutor. Provide a concise, helpful academic answer in markdown. Do not cite files or references.",
        preference: "fast",
        allowFallback: false,
        maxOutputTokens: 500,
        timeoutMs: 6000,
      });

      const safeAnswer = String(answer || "").trim() || GENERAL_ANSWER_FALLBACK;
      this.logger.log(`ask-general completed durationMs=${Date.now() - startedAt} answerLength=${safeAnswer.length}`);

      return {
        answer: safeAnswer,
        answerType: "general" as const,
      };
    } catch (error: any) {
      this.logger.warn(`ask-general failed, returning graceful fallback durationMs=${Date.now() - startedAt} error=${error?.message || String(error)}`);
      return {
        answer: GENERAL_ANSWER_FALLBACK,
        answerType: "general" as const,
      };
    }
  }

  @Post("search-kb")
  @HttpCode(HttpStatus.OK)
  async searchKnowledgeBase(@Body() body: SearchKnowledgeBaseBody) {
    const query = this.normalizeQuery(body?.query);
    this.ensureValidQuery(query);

    const selectedFileIds = this.normalizeSelectedFileIds(body?.selectedFileIds);
    const context = this.normalizeContext(body?.context);
    const startedAt = Date.now();

    this.logger.log(
      `search-kb requested queryLength=${query.length} selectedFiles=${selectedFileIds.length} contextMessages=${context?.length || 0}`,
    );

    const parsedSubjectId = Number.isInteger(Number(body?.subjectId)) ? Number(body?.subjectId) : undefined;
    const safeMetadata = body?.metadata && typeof body.metadata === "object" ? body.metadata : undefined;

    let retrievedChunks: RetrievedChunk[] = [];
    try {
      retrievedChunks = await this.retrieveChunksWithTimeout({
        query,
        subjectId: parsedSubjectId,
        chapterId: String(body?.chapterId || "").trim() || undefined,
        subtopicId: String(body?.subtopicId || "").trim() || undefined,
        selectedFileIds: selectedFileIds.length > 0 ? selectedFileIds : undefined,
        topK: 8,
      });
    } catch (error: any) {
      this.logger.warn(`search-kb RAG retrieval failed: ${error?.message || String(error)}`);
      retrievedChunks = [];
    }

    const ragReferences = this.mapRetrievedChunksToReferences(retrievedChunks);
    const ragSources = Array.from(new Set(ragReferences.map((reference) => reference.fileName)));
    const hasWebhook = Boolean(process.env.N8N_TUTOR_KB_WEBHOOK || process.env.N8N_TUTOR_WEBHOOK);

    if (hasWebhook) {
      try {
        const flow = await this.n8nService.orchestrateKnowledgeBaseAnswer({
          query,
          context,
          subjectId: parsedSubjectId,
          chapterId: String(body?.chapterId || "").trim() || undefined,
          subtopicId: String(body?.subtopicId || "").trim() || undefined,
          selectedFileIds: selectedFileIds.length > 0 ? selectedFileIds : undefined,
          metadata: safeMetadata,
          retrievedChunks,
          sources: ragSources,
        });

        const content = String(flow?.data?.content || "").trim();
        if (flow?.ok && content) {
          const fallbackSources = Array.isArray(flow.data?.sources) ? flow.data.sources : [];
          const n8nReferences = this.extractReferencesFromPayload(flow.raw || flow.data?.raw, fallbackSources);
          const references = this.mergeReferences(n8nReferences, ragReferences);
          const fileMetadata = this.buildFileMetadata(references);

          this.logger.log(
            `search-kb completed durationMs=${Date.now() - startedAt} provider=n8n references=${references.length} metadataFiles=${fileMetadata.length}`,
          );

          return {
            success: true,
            answer: content,
            answerType: "knowledge_base" as const,
            references,
            fileMetadata,
            provider: "n8n" as const,
            sourceLabel: "knowledge-base",
            confidenceLabel: this.topConfidenceLabel(references),
            message: "Knowledge base result found",
          };
        }

        this.logger.warn("search-kb n8n returned empty/unusable payload; trying internal KB fallback");
      } catch (error: any) {
        this.logger.warn(`search-kb n8n orchestration failed: ${error?.message || String(error)}`);
      }
    } else {
      this.logger.warn("search-kb webhook missing; using internal fallback path");
    }

    if (ragReferences.length > 0) {
      const prompt = this.tutorPromptBuilder.buildKnowledgeBaseFallbackPrompt({
        userQuery: query,
        chunks: retrievedChunks,
      });

      const internalAnswer = await this.geminiService.generateText({
        systemPrompt: prompt,
        userPrompt: query,
        preference: "fast",
        allowFallback: false,
        timeoutMs: 7000,
        maxOutputTokens: 700,
      }).catch(() => "");

      const finalAnswer = String(internalAnswer || "").trim() || KNOWLEDGE_BASE_ANSWER_FALLBACK;
      const fileMetadata = this.buildFileMetadata(ragReferences);

      this.logger.log(
        `search-kb completed durationMs=${Date.now() - startedAt} provider=internal references=${ragReferences.length} metadataFiles=${fileMetadata.length}`,
      );

      return {
        success: true,
        answer: finalAnswer,
        answerType: "knowledge_base" as const,
        references: ragReferences,
        fileMetadata,
        provider: "internal" as const,
        sourceLabel: "rag-fallback",
        confidenceLabel: this.topConfidenceLabel(ragReferences),
        message: "Knowledge base partial fallback used",
      };
    }

    const generalFallbackAnswer = await this.generateGeneralFallbackAnswer(query);
    this.logger.warn("search-kb no usable KB evidence; returning graceful general fallback answer");

    return {
      success: false,
      answer: generalFallbackAnswer,
      answerType: "knowledge_base" as const,
      references: [],
      fileMetadata: [],
      provider: "fallback" as const,
      sourceLabel: "general-fallback",
      confidenceLabel: "low" as const,
      message: "Knowledge base unavailable, returned general fallback answer.",
    };
  }
}
