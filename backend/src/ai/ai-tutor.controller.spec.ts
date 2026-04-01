import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { AiTutorController } from "./ai-tutor.controller";
import { GeminiService } from "./gemini.service";
import { N8nService } from "../n8n/n8n.service";
import { RagRetrievalService } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";

describe("AiTutorController ask-general", () => {
  let controller: AiTutorController;

  const geminiMock = {
    generateText: jest.fn(),
  };

  const n8nMock = {
    orchestrateKnowledgeBaseAnswer: jest.fn(),
  };

  const ragRetrievalMock = {
    retrieveChunks: jest.fn(),
  };

  const tutorPromptBuilderMock = {
    buildKnowledgeBaseFallbackPrompt: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiTutorController],
      providers: [
        { provide: GeminiService, useValue: geminiMock },
        { provide: N8nService, useValue: n8nMock },
        { provide: RagRetrievalService, useValue: ragRetrievalMock },
        { provide: TutorPromptBuilderService, useValue: tutorPromptBuilderMock },
      ],
    }).compile();

    controller = module.get<AiTutorController>(AiTutorController);
  });

  it("returns general answer payload", async () => {
    geminiMock.generateText.mockResolvedValue("Fast answer");

    const result = await controller.askGeneral({ query: "Explain recursion" });

    expect(result).toEqual({
      answer: "Fast answer",
      answerType: "general",
    });

    expect(geminiMock.generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        userPrompt: "Explain recursion",
        preference: "fast",
        allowFallback: false,
      }),
    );
  });

  it("returns graceful fallback when general model call fails", async () => {
    geminiMock.generateText.mockRejectedValue(new Error("timeout"));

    const result = await controller.askGeneral({ query: "Explain recursion" });

    expect(result.answerType).toBe("general");
    expect(result.answer).toContain("Please try again in a few seconds");
  });

  it("rejects empty query", async () => {
    await expect(controller.askGeneral({ query: "   " })).rejects.toBeInstanceOf(BadRequestException);
    expect(geminiMock.generateText).not.toHaveBeenCalled();
  });

  it("returns knowledge-base payload from n8n flow", async () => {
    const previousWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
    process.env.N8N_TUTOR_KB_WEBHOOK = "http://localhost:5678/webhook/tutor-kb";

    ragRetrievalMock.retrieveChunks.mockResolvedValue([]);

    n8nMock.orchestrateKnowledgeBaseAnswer.mockResolvedValue({
      ok: true,
      flow: "knowledge-base-grounded-answer",
      provider: "n8n",
      data: {
        ok: true,
        content: "KB grounded answer",
        answerMode: "grounded",
        sources: ["Handout A.pdf"],
        noMatch: false,
      },
      raw: {
        sources: [
          {
            fileName: "Handout A.pdf",
            snippet: "This section explains Laplace transform basics.",
            section: "Module 1",
            page: 4,
            relevanceScore: 0.93,
            fileType: "pdf",
            workspace: "mathematics",
            kbId: "kb-1",
          },
        ],
      },
    });

    const result = await controller.searchKnowledgeBase({
      query: "Explain Laplace transform",
      selectedFileIds: ["file-1"],
      subjectId: 2,
    });

    expect(result).toEqual({
      success: true,
      answer: "KB grounded answer",
      answerType: "knowledge_base",
      references: [
        {
          fileName: "Handout A.pdf",
          snippet: "This section explains Laplace transform basics.",
          summary: "This section explains Laplace transform basics.",
          section: "Module 1",
          page: 4,
          relevance: 0.93,
          confidenceLabel: "low",
          sourceLabel: "knowledge-base",
          fileType: "pdf",
          workspace: "mathematics",
          kbId: "kb-1",
          chunkIndex: undefined,
        },
      ],
      fileMetadata: [
        {
          fileName: "Handout A.pdf",
          fileType: "pdf",
          workspace: "mathematics",
          kbId: "kb-1",
        },
      ],
      provider: "n8n",
      sourceLabel: "knowledge-base",
      confidenceLabel: "low",
      message: "Knowledge base result found",
    });

    expect(n8nMock.orchestrateKnowledgeBaseAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "Explain Laplace transform",
        selectedFileIds: ["file-1"],
        subjectId: 2,
      }),
    );

    if (previousWebhook === undefined) {
      delete process.env.N8N_TUTOR_KB_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_KB_WEBHOOK = previousWebhook;
    }
  });

  it("returns graceful fallback when search-kb webhook is missing", async () => {
    const previousKbWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
    const previousTutorWebhook = process.env.N8N_TUTOR_WEBHOOK;
    delete process.env.N8N_TUTOR_KB_WEBHOOK;
    delete process.env.N8N_TUTOR_WEBHOOK;

    ragRetrievalMock.retrieveChunks.mockResolvedValue([]);
    geminiMock.generateText.mockResolvedValue("General fallback answer");

    const result = await controller.searchKnowledgeBase({
      query: "Explain Laplace transform",
    });

    expect(result.answerType).toBe("knowledge_base");
    expect(result.success).toBe(false);
    expect(result.references).toEqual([]);
    expect(result.fileMetadata).toEqual([]);
    expect(result.provider).toBe("fallback");
    expect(result.sourceLabel).toBe("general-fallback");
    expect(result.confidenceLabel).toBe("low");
    expect(result.answer).toContain("General fallback answer");
    expect(n8nMock.orchestrateKnowledgeBaseAnswer).not.toHaveBeenCalled();

    if (previousKbWebhook === undefined) {
      delete process.env.N8N_TUTOR_KB_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_KB_WEBHOOK = previousKbWebhook;
    }

    if (previousTutorWebhook === undefined) {
      delete process.env.N8N_TUTOR_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_WEBHOOK = previousTutorWebhook;
    }
  });

  it("returns graceful fallback when search-kb orchestration throws", async () => {
    const previousWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
    process.env.N8N_TUTOR_KB_WEBHOOK = "http://localhost:5678/webhook/tutor-kb";

    ragRetrievalMock.retrieveChunks.mockResolvedValue([]);
    geminiMock.generateText.mockResolvedValue("General fallback answer");

    n8nMock.orchestrateKnowledgeBaseAnswer.mockRejectedValue(new Error("n8n timeout"));

    const result = await controller.searchKnowledgeBase({
      query: "Explain Laplace transform",
    });

    expect(result.answerType).toBe("knowledge_base");
    expect(result.success).toBe(false);
    expect(result.references).toEqual([]);
    expect(result.fileMetadata).toEqual([]);
    expect(result.provider).toBe("fallback");
    expect(result.sourceLabel).toBe("general-fallback");
    expect(result.confidenceLabel).toBe("low");
    expect(result.answer).toContain("General fallback answer");

    if (previousWebhook === undefined) {
      delete process.env.N8N_TUTOR_KB_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_KB_WEBHOOK = previousWebhook;
    }
  });

  it("rejects empty query on search-kb", async () => {
    await expect(controller.searchKnowledgeBase({ query: "   " })).rejects.toBeInstanceOf(BadRequestException);
    expect(n8nMock.orchestrateKnowledgeBaseAnswer).not.toHaveBeenCalled();
  });
});
