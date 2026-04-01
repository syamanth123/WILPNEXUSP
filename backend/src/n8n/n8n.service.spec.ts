import { of, throwError } from 'rxjs';
import { N8nService } from './n8n.service';

describe('N8nService tutor KB response mapping', () => {
  const originalKbWebhook = process.env.N8N_TUTOR_KB_WEBHOOK;
  const originalTutorWebhook = process.env.N8N_TUTOR_WEBHOOK;
  const originalKbIngestionWebhook = process.env.N8N_KB_INGESTION_WEBHOOK;

  afterEach(() => {
    if (originalKbWebhook === undefined) {
      delete process.env.N8N_TUTOR_KB_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_KB_WEBHOOK = originalKbWebhook;
    }

    if (originalTutorWebhook === undefined) {
      delete process.env.N8N_TUTOR_WEBHOOK;
    } else {
      process.env.N8N_TUTOR_WEBHOOK = originalTutorWebhook;
    }

    if (originalKbIngestionWebhook === undefined) {
      delete process.env.N8N_KB_INGESTION_WEBHOOK;
    } else {
      process.env.N8N_KB_INGESTION_WEBHOOK = originalKbIngestionWebhook;
    }

    jest.restoreAllMocks();
  });

  it('maps format A (success/answer/sources) into unified KB result', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'http://localhost:5678/webhook/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: {
            success: true,
            answer: 'Grounded answer from source A',
            sources: [
              {
                title: 'Module 1 Notes.pdf',
                excerpt: 'Relevant excerpt A',
                pageNumber: 3,
                sourceType: 'pdf',
              },
            ],
          },
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'Explain Laplace transform',
    });

    expect(result).toEqual({
      success: true,
      answer: 'Grounded answer from source A',
      matches: [
        {
          title: 'Module 1 Notes.pdf',
          snippet: 'Relevant excerpt A',
          page: 3,
          sourceType: 'pdf',
        },
      ],
      message: 'Knowledge base result found',
      raw: expect.any(Object),
    });
  });

  it('uses webhook-test URL during testing when configured', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'https://wilp-nexus.app.n8n.cloud/webhook-test/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: {
            success: false,
            answer: '',
            matches: [],
            message: 'No relevant knowledge base content found.',
          },
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);

    await service.searchTutorKnowledgeBase({
      question: 'testing webhook-test route',
      filters: {
        subject: 'mathematics',
        chapter: 'module-1',
        subtopic: 'laplace',
        fileIds: ['kb-1'],
      },
    });

    expect(httpServiceMock.post).toHaveBeenCalledWith(
      'https://wilp-nexus.app.n8n.cloud/webhook-test/tutor-kb',
      expect.objectContaining({
        question: 'testing webhook-test route',
        filters: expect.objectContaining({
          subject: 'mathematics',
          chapter: 'module-1',
          subtopic: 'laplace',
          fileIds: ['kb-1'],
        }),
      }),
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
  });

  it('uses production webhook URL after publish when configured', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'https://wilp-nexus.app.n8n.cloud/webhook/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: {
            success: true,
            answer: 'production webhook answer',
            matches: [{ title: 'Prod Source.pdf' }],
          },
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'production webhook route',
    });

    expect(httpServiceMock.post).toHaveBeenCalledWith(
      'https://wilp-nexus.app.n8n.cloud/webhook/tutor-kb',
      expect.objectContaining({ question: 'production webhook route' }),
      expect.objectContaining({ timeout: expect.any(Number) }),
    );

    expect(result.success).toBe(true);
    expect(result.answer).toBe('production webhook answer');
    expect(result.matches).toEqual([{ title: 'Prod Source.pdf' }]);
  });

  it('maps format B (answer/matches) into unified KB result', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'http://localhost:5678/webhook/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: {
            answer: 'Grounded answer from matches',
            matches: [
              {
                title: 'Chapter 2 Handout',
                snippet: 'Important snippet',
                page: '12',
                fileType: 'docx',
              },
            ],
          },
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'What is communication model?',
    });

    expect(result.success).toBe(true);
    expect(result.answer).toBe('Grounded answer from matches');
    expect(result.matches).toEqual([
      {
        title: 'Chapter 2 Handout',
        snippet: 'Important snippet',
        page: 12,
        sourceType: 'docx',
      },
    ]);
    expect(result.message).toBe('Knowledge base result found');
  });

  it('maps format C (data.answer/data.sources) into unified KB result', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'http://localhost:5678/webhook/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: {
            data: {
              answer: 'Grounded answer from nested data',
              sources: [
                {
                  fileName: 'Module 3 Slides',
                  snippet: 'Nested snippet',
                  page: 8,
                  fileType: 'pptx',
                },
              ],
            },
          },
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'Explain process lifecycle',
    });

    expect(result.success).toBe(true);
    expect(result.answer).toBe('Grounded answer from nested data');
    expect(result.matches).toEqual([
      {
        title: 'Module 3 Slides',
        snippet: 'Nested snippet',
        page: 8,
        sourceType: 'pptx',
      },
    ]);
    expect(result.message).toBe('Knowledge base result found');
  });

  it('returns safe unavailable response when webhook request fails', async () => {
    process.env.N8N_TUTOR_KB_WEBHOOK = 'http://localhost:5678/webhook/tutor-kb';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(throwError(() => new Error('socket hang up'))),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'Explain queues',
    });

    expect(result).toEqual({
      success: false,
      answer: '',
      matches: [],
      message: 'Knowledge base is currently unavailable.',
    });
  });

  it('returns safe unavailable response when no KB webhook is configured', async () => {
    delete process.env.N8N_TUTOR_KB_WEBHOOK;
    delete process.env.N8N_TUTOR_WEBHOOK;

    const httpServiceMock = {
      post: jest.fn(),
    };

    const service = new N8nService(httpServiceMock as any);

    const result = await service.searchTutorKnowledgeBase({
      question: 'Explain stack vs queue',
    });

    expect(httpServiceMock.post).not.toHaveBeenCalled();
    expect(result).toEqual({
      success: false,
      answer: '',
      matches: [],
      message: 'Knowledge base is currently unavailable.',
    });
  });

  it('treats empty successful KB ingestion webhook response as accepted', async () => {
    process.env.N8N_KB_INGESTION_WEBHOOK = 'http://localhost:5678/webhook/kb-ingestion';

    const httpServiceMock = {
      post: jest.fn().mockReturnValue(
        of({
          data: undefined,
        }),
      ),
    };

    const service = new N8nService(httpServiceMock as any);
    const result = await service.triggerKbIngestion({
      fileId: 'kb-1',
      fileUrl: 'http://localhost:3000/uploads/knowledge-base/file.pdf',
      fileName: 'file.pdf',
      fileType: 'pdf',
      workspace: 'mathematics',
    });

    expect(result.accepted).toBe(true);
    expect(result.queued).toBe(true);
    expect(result.provider).toBe('n8n');
  });

  it('skips KB ingestion webhook call when required payload fields are missing', async () => {
    process.env.N8N_KB_INGESTION_WEBHOOK = 'http://localhost:5678/webhook/kb-ingestion';

    const httpServiceMock = {
      post: jest.fn(),
    };

    const service = new N8nService(httpServiceMock as any);
    const result = await service.triggerKbIngestion({
      fileId: 'kb-1',
      fileUrl: '',
      fileName: 'file.pdf',
      fileType: 'pdf',
      workspace: 'mathematics',
    });

    expect(httpServiceMock.post).not.toHaveBeenCalled();
    expect(result).toEqual({
      accepted: false,
      queued: false,
      provider: 'fallback',
      message: 'Missing required ingestion payload fields (fileId, fileUrl, workspace).',
    });
  });
});
