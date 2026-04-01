import { Test, TestingModule } from "@nestjs/testing";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { RagRetrievalService, RetrievedChunk } from "./rag-retrieval.service";
import { TutorPromptBuilderService } from "./tutor-prompt-builder.service";
import { N8nService } from "../n8n/n8n.service";
import { GeminiService } from "./gemini.service";
import { parseSseDataPayloads } from "./sse-test-utils";

type MockRes = {
  setHeader: jest.Mock;
  flushHeaders: jest.Mock;
  on: jest.Mock;
  write: jest.Mock;
  end: jest.Mock;
  writes: string[];
};

describe("AiController Phase 1 tutor flows", () => {
  let controller: AiController;
  let warnSpy: jest.SpyInstance;

  const aiMock = {
    chatStreamSse: jest.fn(),
  };

  const ragMock = {
    retrieveChunks: jest.fn(),
  };

  const promptBuilderMock = {
    buildTutorPrompt: jest.fn().mockReturnValue("phase-2-prompt"),
  };

  const n8nMock = {};
  const geminiMock = {};

  const createRes = (): MockRes => {
    const handlers: Record<string, Function[]> = {};
    const writes: string[] = [];

    return {
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      on: jest.fn((event: string, cb: Function) => {
        handlers[event] = handlers[event] || [];
        handlers[event].push(cb);
      }),
      write: jest.fn((payload: string) => {
        writes.push(payload);
      }),
      end: jest.fn(),
      writes,
    };
  };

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

  const partialChunk = (fileName: string): RetrievedChunk => ({
    id: `${fileName}-id`,
    kbId: `${fileName}-kb`,
    content: `content for ${fileName}`,
    chunkIndex: 0,
    metadata: {},
    title: fileName,
    fileName,
    relevanceScore: 1,
    relevanceStatus: "partial",
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    aiMock.chatStreamSse.mockImplementation(async ({ onToken, onDone }: any) => {
      onToken("token-1");
      onDone();
    });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [
        { provide: AiService, useValue: aiMock },
        { provide: GeminiService, useValue: geminiMock },
        { provide: N8nService, useValue: n8nMock },
        { provide: RagRetrievalService, useValue: ragMock },
        { provide: TutorPromptBuilderService, useValue: promptBuilderMock },
      ],
    }).compile();

    controller = module.get<AiController>(AiController);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("emits grounded KB answer with sources on explicit KB route", async () => {
    ragMock.retrieveChunks.mockResolvedValue([
      highChunk("File A"),
      highChunk("File B"),
      partialChunk("File C"),
    ]);

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Explain Laplace transform" }],
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);

    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("grounded");
    expect(payloads[0].sources).toEqual(["File A", "File B"]);
    expect(payloads[1].choices[0].delta.content).toBe("token-1");
    expect(promptBuilderMock.buildTutorPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ answerMode: "grounded" }),
    );
  });

  it("emits hybrid KB answer when only partial relevance exists", async () => {
    ragMock.retrieveChunks.mockResolvedValue([
      partialChunk("Partial Doc"),
    ]);

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Explain this chapter quickly" }],
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);

    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("hybrid");
    expect(payloads[0].sources).toEqual(["Partial Doc"]);
    expect(promptBuilderMock.buildTutorPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ answerMode: "hybrid" }),
    );
  });

  it("returns no-match fallback on KB route when no useful chunks are found", async () => {
    ragMock.retrieveChunks.mockResolvedValue([]);

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "What is curiosity?" }],
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);

    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0].noMatch).toBe(true);
    expect(payloads[0].canCreateDoubt).toBe(true);
    expect(payloads[0]).not.toHaveProperty("sources");
    expect(promptBuilderMock.buildTutorPrompt).not.toHaveBeenCalled();
    expect(aiMock.chatStreamSse).not.toHaveBeenCalled();
  });

  it("keeps /ai/tutor-chat general-only and never retrieves KB", async () => {
    const res = createRes();

    await controller.tutorChat(
      {
        messages: [{ role: "user", content: "hi" }],
        subjectId: 1,
        retrievalMode: "knowledge-base",
        searchInFiles: true,
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);

    expect(ragMock.retrieveChunks).not.toHaveBeenCalled();
    expect(payloads[0].messageType).toBe("assistant_general");
    expect(payloads[0].answerMode).toBe("general");
  });

  it("falls back to no-match response when KB retrieval throws", async () => {
    ragMock.retrieveChunks.mockRejectedValue(new Error("db timeout"));

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Define recursion" }],
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);

    expect(payloads[0].messageType).toBe("assistant_kb");
    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0].noMatch).toBe(true);
    expect(payloads[0].canCreateDoubt).toBe(true);
    expect(promptBuilderMock.buildTutorPrompt).not.toHaveBeenCalled();
    expect(aiMock.chatStreamSse).not.toHaveBeenCalled();
  });

  it("keeps SSE contract order by emitting metadata before token payloads", async () => {
    ragMock.retrieveChunks.mockResolvedValue([highChunk("Order File")]);

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Explain order of operations" }],
      } as any,
      res as any,
    );

    expect(res.writes[0]).toContain("answerMode");
    expect(res.writes[1]).toContain("choices");
  });

  it("deduplicates sources when multiple chunks point to the same file", async () => {
    ragMock.retrieveChunks.mockResolvedValue([
      partialChunk("Same File"),
      partialChunk("Same File"),
    ]);

    const res = createRes();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Explain this chapter section" }],
      } as any,
      res as any,
    );

    const payloads = parseSseDataPayloads(res.writes);
    expect(payloads[0].answerMode).toBe("hybrid");
    expect(payloads[0].sources).toEqual(["Same File"]);
  });

  it("falls back quickly when KB retrieval is slow", async () => {
    ragMock.retrieveChunks.mockImplementation(
      () => new Promise<RetrievedChunk[]>(() => undefined),
    );

    const res = createRes();
    const startedAt = Date.now();

    await controller.tutorKnowledgeBaseSearch(
      {
        messages: [{ role: "user", content: "Explain recursion with examples" }],
      } as any,
      res as any,
    );

    const elapsedMs = Date.now() - startedAt;
    const payloads = parseSseDataPayloads(res.writes);

    expect(payloads[0].answerMode).toBe("general");
    expect(payloads[0].noMatch).toBe(true);
    expect(payloads[0].canCreateDoubt).toBe(true);
    expect(aiMock.chatStreamSse).not.toHaveBeenCalled();
    expect(elapsedMs).toBeLessThan(2000);
  });
});
