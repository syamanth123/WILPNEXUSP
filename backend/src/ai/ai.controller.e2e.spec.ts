import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { RagRetrievalService, RetrievedChunk } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";
import { N8nService } from "../n8n/n8n.service";
import { GeminiService } from "./gemini.service";
import { hasSseDoneEvent, parseSseRawDataPayloads } from "./sse-test-utils";

describe("AiController tutor-chat SSE route", () => {
  let app: INestApplication;
  let warnSpy: jest.SpyInstance;

  const aiMock = {
    chatStreamSse: jest.fn(),
  };

  const ragMock = {
    retrieveChunks: jest.fn(),
  };

  const promptBuilderMock = {
    buildTutorPrompt: jest.fn().mockReturnValue("phase-2-e2e-prompt"),
  };

  const n8nMock = {};
  const geminiMock = {};

  const highChunk = (fileName: string): RetrievedChunk => ({
    id: `${fileName}-id`,
    kbId: `${fileName}-kb`,
    content: `content for ${fileName}`,
    chunkIndex: 0,
    metadata: {},
    title: fileName,
    fileName,
    relevanceScore: 3,
    relevanceStatus: "high",
  });

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [
        { provide: AiService, useValue: aiMock },
        { provide: GeminiService, useValue: geminiMock },
        { provide: N8nService, useValue: n8nMock },
        { provide: RagRetrievalService, useValue: ragMock },
        { provide: TutorPromptBuilderService, useValue: promptBuilderMock },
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
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    aiMock.chatStreamSse.mockImplementation(async ({ onToken, onDone }: any) => {
      onToken("token-1");
      onDone();
    });
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("streams grounded KB metadata first on explicit KB route, then tokens, and terminates with [DONE]", async () => {
    ragMock.retrieveChunks.mockResolvedValue([highChunk("File A"), highChunk("File B")]);

    const res = await request(app.getHttpServer())
      .post("/ai/tutor-kb-search")
      .set("Accept", "text/event-stream")
      .send({
        messages: [{ role: "user", content: "Explain Laplace transform" }],
      });

    expect(res.status).toBe(201);
    expect(res.headers["content-type"]).toContain("text/event-stream");

    const payloads = parseSseRawDataPayloads(res.text);
    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("grounded");
    expect(payloads[0].sources).toEqual(["File A", "File B"]);
    expect(payloads[1].choices[0].delta.content).toBe("token-1");
    expect(hasSseDoneEvent(res.text)).toBe(true);
  });

  it("keeps /ai/tutor-chat general-only and omits KB sources", async () => {
    ragMock.retrieveChunks.mockResolvedValue([highChunk("Should Not Be Used")]);

    const res = await request(app.getHttpServer())
      .post("/ai/tutor-chat")
      .set("Accept", "text/event-stream")
      .send({
        messages: [{ role: "user", content: "What is curiosity?" }],
        retrievalMode: "knowledge-base",
        searchInFiles: true,
      });

    const payloads = parseSseRawDataPayloads(res.text);

    expect(ragMock.retrieveChunks).not.toHaveBeenCalled();
    expect(payloads[0].messageType).toBe("assistant_general");
    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0]).not.toHaveProperty("sources");
    expect(hasSseDoneEvent(res.text)).toBe(true);
  });

  it("ignores malicious KB flags on /ai/tutor-chat and never enters KB retrieval", async () => {
    ragMock.retrieveChunks.mockResolvedValue([highChunk("Never Retrieved")]);

    const res = await request(app.getHttpServer())
      .post("/ai/tutor-chat")
      .set("Accept", "text/event-stream")
      .send({
        messages: [{ role: "user", content: "Explain recursion" }],
        retrievalMode: "knowledge-base",
        searchInFiles: true,
        includeReferences: true,
        selectedFileIds: ["kb-1", "kb-2"],
      });

    const payloads = parseSseRawDataPayloads(res.text);

    expect(ragMock.retrieveChunks).not.toHaveBeenCalled();
    expect(payloads[0].messageType).toBe("assistant_general");
    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0]).not.toHaveProperty("sources");
    expect(hasSseDoneEvent(res.text)).toBe(true);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Ignoring KB flags on /ai/tutor-chat"),
      expect.objectContaining({
        retrievalMode: "knowledge-base",
        searchInFiles: true,
        includeReferences: true,
      }),
    );
  });

  it("fails open to no-match response when explicit KB retrieval throws", async () => {
    ragMock.retrieveChunks.mockRejectedValue(new Error("db timeout"));

    const res = await request(app.getHttpServer())
      .post("/ai/tutor-kb-search")
      .set("Accept", "text/event-stream")
      .send({
        messages: [{ role: "user", content: "Define recursion" }],
      });

    const payloads = parseSseRawDataPayloads(res.text);

    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0].noMatch).toBe(true);
    expect(payloads[0].canCreateDoubt).toBe(true);
    expect(aiMock.chatStreamSse).not.toHaveBeenCalled();
    expect(hasSseDoneEvent(res.text)).toBe(true);
  });

  it("falls back quickly when explicit KB retrieval is slow", async () => {
    ragMock.retrieveChunks.mockImplementation(
      () => new Promise<RetrievedChunk[]>(() => undefined),
    );

    const startedAt = Date.now();
    const res = await request(app.getHttpServer())
      .post("/ai/tutor-kb-search")
      .set("Accept", "text/event-stream")
      .send({
        messages: [{ role: "user", content: "Explain recursion with examples" }],
      });
    const elapsedMs = Date.now() - startedAt;

    const payloads = parseSseRawDataPayloads(res.text);

    expect(payloads[0].answerMode).toBe("general");
    expect(elapsedMs).toBeLessThan(2000);
    expect(hasSseDoneEvent(res.text)).toBe(true);
  });
});
