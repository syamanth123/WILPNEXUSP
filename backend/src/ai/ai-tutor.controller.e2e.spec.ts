import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { AiTutorController } from "./ai-tutor.controller";
import { GeminiService } from "./gemini.service";
import { N8nService } from "../n8n/n8n.service";
import { RagRetrievalService } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";

describe("AiTutorController ask-general route", () => {
  let app: INestApplication;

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

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AiTutorController],
      providers: [
        { provide: GeminiService, useValue: geminiMock },
        { provide: N8nService, useValue: n8nMock },
        { provide: RagRetrievalService, useValue: ragRetrievalMock },
        { provide: TutorPromptBuilderService, useValue: tutorPromptBuilderMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    geminiMock.generateText.mockResolvedValue("Quick general answer");
    ragRetrievalMock.retrieveChunks.mockResolvedValue([]);
    n8nMock.orchestrateKnowledgeBaseAnswer.mockResolvedValue({
      ok: true,
      flow: "knowledge-base-grounded-answer",
      provider: "n8n",
      data: {
        ok: true,
        content: "Knowledge-base answer",
        answerMode: "grounded",
        sources: ["Module 1.pdf"],
        noMatch: false,
      },
      raw: {
        references: [
          {
            fileName: "Module 1.pdf",
            snippet: "Integration by parts appears in this section.",
            section: "Chapter 3",
            pageNumber: 12,
            relevance: 0.88,
            fileType: "pdf",
            workspace: "mathematics",
            kbId: "kb-2",
          },
        ],
      },
    });
  });

  it("returns general answer payload", async () => {
    const response = await request(app.getHttpServer())
      .post("/ai-tutor/ask-general")
      .send({ query: "Explain recursion" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      answer: "Quick general answer",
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

  it("returns 400 for empty query", async () => {
    const response = await request(app.getHttpServer())
      .post("/ai-tutor/ask-general")
      .send({ query: "   " });

    expect(response.status).toBe(400);
    expect(geminiMock.generateText).not.toHaveBeenCalled();
  });

  it("returns graceful fallback answer when general model call fails", async () => {
    geminiMock.generateText.mockRejectedValue(new Error("timeout"));

    const response = await request(app.getHttpServer())
      .post("/ai-tutor/ask-general")
      .send({ query: "Explain recursion" });

    expect(response.status).toBe(200);
    expect(response.body.answerType).toBe("general");
    expect(String(response.body.answer || "")).toContain("Please try again in a few seconds");
  });

  it("returns knowledge-base answer payload", async () => {
    const previousWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
    process.env.N8N_TUTOR_KB_WEBHOOK = "http://localhost:5678/webhook/tutor-kb";

    const response = await request(app.getHttpServer())
      .post("/ai-tutor/search-kb")
      .send({ query: "Explain integration by parts", selectedFileIds: ["file-1"] });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      answer: "Knowledge-base answer",
      answerType: "knowledge_base",
      references: [
        {
          fileName: "Module 1.pdf",
          snippet: "Integration by parts appears in this section.",
          summary: "Integration by parts appears in this section.",
          section: "Chapter 3",
          page: 12,
          relevance: 0.88,
          confidenceLabel: "low",
          sourceLabel: "knowledge-base",
          fileType: "pdf",
          workspace: "mathematics",
          kbId: "kb-2",
          chunkIndex: undefined,
        },
      ],
      fileMetadata: [
        {
          fileName: "Module 1.pdf",
          fileType: "pdf",
          workspace: "mathematics",
          kbId: "kb-2",
        },
      ],
      provider: "n8n",
      sourceLabel: "knowledge-base",
      confidenceLabel: "low",
      message: "Knowledge base result found",
    });

    expect(n8nMock.orchestrateKnowledgeBaseAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "Explain integration by parts",
        selectedFileIds: ["file-1"],
      }),
    );

    if (previousWebhook === undefined) {
      delete process.env.N8N_TUTOR_KB_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_KB_WEBHOOK = previousWebhook;
    }
  });

  it("returns graceful fallback payload when search-kb webhook is missing", async () => {
    const previousKbWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
    const previousTutorWebhook = process.env.N8N_TUTOR_WEBHOOK;
    delete process.env.N8N_TUTOR_KB_WEBHOOK;
    delete process.env.N8N_TUTOR_WEBHOOK;

    geminiMock.generateText.mockResolvedValue("General fallback answer");

    const response = await request(app.getHttpServer())
      .post("/ai-tutor/search-kb")
      .send({ query: "Explain integration by parts" });

    expect(response.status).toBe(200);
    expect(response.body.answerType).toBe("knowledge_base");
    expect(response.body.success).toBe(false);
    expect(response.body.references).toEqual([]);
    expect(response.body.fileMetadata).toEqual([]);
    expect(response.body.provider).toBe("fallback");
    expect(response.body.sourceLabel).toBe("general-fallback");
    expect(response.body.confidenceLabel).toBe("low");
    expect(String(response.body.answer || "")).toContain("General fallback answer");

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
});
