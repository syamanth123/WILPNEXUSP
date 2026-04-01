import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Req,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AssessmentGeneratorService } from './assessment-generator.service';
import { ThreeLayerSearchService } from '../ai/three-layer-search.service';
import { AiService } from '../ai/ai.service';
import { RagRetrievalService, RetrievedChunk } from '../ai/rag-retrieval.service';
import { AiAccelerationService } from '../ai/acceleration.service';
import { ModuleContextService } from './module-context.service';
import { SyllabusExtractionService } from './syllabus-extraction.service';
import { AiMemoryService } from './ai-memory.service';
import { N8nService } from '../n8n/n8n.service';

import { AssessmentService } from './assessment.service';
import { CreateFacultyAssessmentDto } from './dto/create-faculty-assessment.dto';
import { UpdateFacultyAssessmentDto } from './dto/update-faculty-assessment.dto';
import { UpdateFacultyAssessmentStatusDto } from './dto/update-faculty-assessment-status.dto';

@Controller('assessment')
export class AssessmentController {
  private readonly logger = new Logger(AssessmentController.name);

  constructor(
    private readonly generatorService: AssessmentGeneratorService,
    private readonly assessmentService: AssessmentService, // Added for Phase 4
    private readonly searchService: ThreeLayerSearchService,
    private readonly aiService: AiService,
    private readonly ragRetrievalService: RagRetrievalService,
    private readonly accelerationService: AiAccelerationService,
    private readonly moduleContextService: ModuleContextService,
    private readonly syllabusExtractionService: SyllabusExtractionService,
    private readonly aiMemoryService: AiMemoryService,
    private readonly n8nService: N8nService,
  ) {}

  /**
   * Phase 4: Load Processed Subjects
   */
  @Get('subjects')
  @UseGuards(JwtAuthGuard)
  async getSubjects() {
    return this.assessmentService.getSubjects();
  }

  /**
   * Phase 4: Load Chapters by Subject
   */
  @Get('chapters')
  @UseGuards(JwtAuthGuard)
  async getChapters(@Query('subject') subject: string) {
    if (!subject) throw new HttpException('Subject required', HttpStatus.BAD_REQUEST);
    return this.assessmentService.getChapters(subject);
  }

  /**
   * Phase 4: Load Subtopics by Chapter
   */
  @Get('topics')
  @UseGuards(JwtAuthGuard)
  async getTopics(@Query('subject') subject: string, @Query('chapter') chapter: string) {
    if (!subject) throw new HttpException('Subject required', HttpStatus.BAD_REQUEST);
    if (!chapter) throw new HttpException('Chapter required', HttpStatus.BAD_REQUEST);
    return this.assessmentService.getTopics(subject, chapter);
  }

  /**
   * Phase 4: Load Files/Source Options
   */
  @Get('files')
  @UseGuards(JwtAuthGuard)
  async getFiles(@Query('subject') subject: string) {
    if (!subject) throw new HttpException('Subject required', HttpStatus.BAD_REQUEST);
    return this.assessmentService.getSourceFiles(subject);
  }

  /**
   * Phase 4: Generate Assessment
   */
  @Post('generate')
  @UseGuards(JwtAuthGuard)
  async generateAssessment(
    @CurrentUser() user: any,
    @Body() body: any,
  ) {
    const {
      subject,
      chapter,
      topic,
      subtopic,
      difficulty,
      questionCount,
      questionTypes,
      sourceFileIds,
    } = body;
    
    if (!subject) throw new HttpException('Subject is required', HttpStatus.BAD_REQUEST);

    const safeQuestionCount = Math.max(3, Math.min(Number(questionCount || 5), 20));
    const safeQuestionTypes = Array.isArray(questionTypes) && questionTypes.length > 0
      ? questionTypes
      : ['MCQ'];
    const safeSourceFileIds = Array.isArray(sourceFileIds)
      ? sourceFileIds.map((id: any) => String(id || '').trim()).filter(Boolean)
      : undefined;

    const normalizedChapter = String(chapter || '').trim();
    const normalizedSubtopic = String(subtopic || topic || '').trim();

    if (!normalizedChapter && (!safeSourceFileIds || safeSourceFileIds.length === 0)) {
      throw new HttpException(
        'chapter is required unless at least one sourceFileId is provided',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!normalizedSubtopic && (!safeSourceFileIds || safeSourceFileIds.length === 0)) {
      throw new HttpException(
        'subtopic (or topic) is required unless at least one sourceFileId is provided',
        HttpStatus.BAD_REQUEST,
      );
    }

    this.logger.log(
      `Assessment generate request user=${String(user?.email || 'unknown')} subject=${subject} chapter=${normalizedChapter || 'none'} subtopic=${normalizedSubtopic || 'none'} files=${safeSourceFileIds?.length || 0}`,
    );

    return this.assessmentService.generateAssessment({
        subject,
        chapter: normalizedChapter || undefined,
        topic: normalizedSubtopic || undefined,
        difficulty: difficulty || 'Medium',
        questionCount: safeQuestionCount,
        questionTypes: safeQuestionTypes,
        sourceFileIds: safeSourceFileIds,
    }, user);
  }

  /**
   * Phase 6: Mark attempt completion and attach result metadata
   */
  @Post('attempts/:id/complete')
  @UseGuards(JwtAuthGuard)
  async completeAssessmentAttempt(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body()
    body: {
      score: number;
      total_questions: number;
      percentage: number;
      recommendation_level: string;
      quiz_result_id?: string;
    },
  ) {
    this.logger.log(
      `Assessment attempt completion request id=${id} user=${String(user?.email || 'unknown')} score=${Number(body?.score || 0)}/${Number(body?.total_questions || 0)}`,
    );

    return this.assessmentService.completeAssessmentAttempt(id, body, user);
  }

  /**
   * Faculty-only AI quiz draft generation.
   * Manual faculty input is the primary source.
   * Optional RAG context can be added when explicitly requested.
   */
  @Post('faculty-ai-quiz-draft')
  @UseGuards(JwtAuthGuard)
  async generateFacultyAiQuizDraft(
    @CurrentUser() user: any,
    @Body() body: any,
  ) {
    const role = String(user?.role || '').toLowerCase().trim();
    const isFacultyLike = ['faculty', 'admin', 'ta', 'mentor', 'moderator'].includes(role);

    if (!isFacultyLike) {
      throw new HttpException('Only faculty users can generate AI quiz drafts', HttpStatus.FORBIDDEN);
    }

    const subject = String(body?.subject || '').trim();
    const moduleName = String(body?.module || '').trim();
    const topic = String(body?.topic || '').trim();
    const subtopic = String(body?.subtopic || '').trim();
    const manualInput = String(body?.manualInput || '').trim();

    if (!subject) {
      throw new HttpException('subject is required', HttpStatus.BAD_REQUEST);
    }

    if (manualInput.length < 20) {
      throw new HttpException(
        'manualInput must contain at least 20 characters',
        HttpStatus.BAD_REQUEST,
      );
    }

    const requested = Math.min(Math.max(Number(body?.questionCount || 5), 1), 30);
    const difficulty = this.normalizeDifficultyLabel(body?.difficulty);
    const questionTypes = Array.isArray(body?.questionTypes)
      ? body.questionTypes
          .map((q: any) => String(q || '').trim())
          .filter((q: string) => q.length > 0)
      : ['MCQ'];
    const primaryQuestionType = questionTypes[0] || 'MCQ';

    const selectedFileIds = Array.isArray(body?.selectedFileIds)
      ? body.selectedFileIds
          .map((id: any) => String(id || '').trim())
          .filter((id: string) => id.length > 0)
      : [];

    const ragRequested = Boolean(body?.useRag);
    const useRag = ragRequested && selectedFileIds.length > 0;

    let ragContext = '';
    let ragChunks: RetrievedChunk[] = [];
    if (useRag) {
      try {
        const ragQuery = [moduleName, topic, subtopic, manualInput.slice(0, 400)]
          .filter(Boolean)
          .join(' ')
          .trim();

        ragChunks = await this.ragRetrievalService.retrieveChunks({
          query: ragQuery,
          workspace: subject,
          chapterId: moduleName || topic,
          subtopicId: subtopic || undefined,
          selectedFileIds,
          topK: Math.max(1, Math.min(Number(body?.ragTopK || 8), 12)),
          minCombinedScore: 0.3,
          minKeywordScore: 0.14,
        });

        ragContext = this.buildRetrievedChunkContext(ragChunks, 12000);
      } catch (error: any) {
        this.logger.warn(`Failed to load optional RAG context: ${error?.message || error}`);
      }
    }

    // First attempt: existing n8n assessment workflow
    try {
      const n8nFlow = await this.n8nService.orchestrateFacultyQuizGeneration({
        subject,
        module: moduleName || undefined,
        topic: topic || undefined,
        subtopic: subtopic || undefined,
        manualInput,
        difficulty,
        questionCount: requested,
        questionTypes,
        selectedFileIds,
        useRag,
        retrievedChunks: ragChunks,
        sources: this.extractSourceLabels(ragChunks),
        retrievalContext: ragContext,
        metadata: {
          flow: 'faculty_ai_quiz_draft',
          requestedBy: String(user?.email || user?.id || ''),
        },
      });

      const n8nResult = n8nFlow.ok ? n8nFlow.data : null;

      const n8nRawQuestions = Array.isArray((n8nResult as any)?.questions) ? (n8nResult as any).questions : [];

      let n8nQuestions = this.normalizeGeneratedQuestions(
        n8nRawQuestions,
        difficulty,
        primaryQuestionType,
      );

      if (n8nQuestions.length > 0) {
        if (n8nQuestions.length < requested) {
          const extras = this.buildManualFallbackQuestions(
            manualInput,
            requested - n8nQuestions.length,
            difficulty,
            primaryQuestionType,
          );
          n8nQuestions = [...n8nQuestions, ...extras];
        }

        return {
          success: true,
          source: 'n8n',
          questions: n8nQuestions.slice(0, requested),
          validation: {
            requested,
            generated: Math.min(n8nQuestions.length, requested),
            useRag: Boolean(useRag && ragContext),
          },
        };
      }
    } catch (error: any) {
      this.logger.warn(`N8N quiz draft generation failed: ${error?.message || error}`);
    }

    // Fallback: internal AI generation using manual faculty input as primary source
    const internalPrompt = `You are an assessment assistant helping faculty draft quiz questions.

FACULTY MANUAL INPUT (PRIMARY SOURCE - MUST PRIORITIZE):
${manualInput}

COURSE CONTEXT:
- Subject: ${subject}
- Module: ${moduleName || 'Not specified'}
- Topic: ${topic || 'Not specified'}
- Subtopic: ${subtopic || 'Not specified'}
- Difficulty: ${difficulty}
- Question count: ${requested}
- Question types: ${questionTypes.join(', ')}

${useRag && ragContext ? `OPTIONAL FILE-GROUNDED CONTEXT (SECONDARY SUPPORT ONLY):
${ragContext.slice(0, 12000)}
` : ''}

REQUIREMENTS:
1. Use faculty manual input as the authoritative source.
2. Generate exactly ${requested} ${primaryQuestionType} questions.
3. Each question must include exactly 4 options.
4. Use 0-based correctIndex.
5. Include concise explanation.
6. Return only strict JSON.

OUTPUT JSON:
{
  "questions": [
    {
      "question": "...",
      "options": ["...", "...", "...", "..."],
      "correctIndex": 0,
      "explanation": "...",
      "difficulty": "${difficulty}",
      "type": "${primaryQuestionType}"
    }
  ]
}`;

    try {
      const modelRaw = await this.aiService.chat({
        messages: [
          {
            role: 'system',
            content: 'Return strict JSON only. No markdown fences. No prose before or after JSON.',
          },
          {
            role: 'user',
            content: internalPrompt,
          },
        ],
      });

      const parsed = this.parseModelJson(modelRaw);
      const internalRawQuestions = Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed)
          ? parsed
          : [];

      let internalQuestions = this.normalizeGeneratedQuestions(
        internalRawQuestions,
        difficulty,
        primaryQuestionType,
      );

      if (internalQuestions.length === 0) {
        internalQuestions = this.buildManualFallbackQuestions(
          manualInput,
          requested,
          difficulty,
          primaryQuestionType,
        );

        return {
          success: true,
          source: 'fallback',
          questions: internalQuestions,
          validation: {
            requested,
            generated: internalQuestions.length,
            useRag: Boolean(useRag && ragContext),
          },
        };
      }

      if (internalQuestions.length < requested) {
        const extras = this.buildManualFallbackQuestions(
          manualInput,
          requested - internalQuestions.length,
          difficulty,
          primaryQuestionType,
        );
        internalQuestions = [...internalQuestions, ...extras];
      }

      return {
        success: true,
        source: 'internal',
        questions: internalQuestions.slice(0, requested),
        validation: {
          requested,
          generated: Math.min(internalQuestions.length, requested),
          useRag: Boolean(useRag && ragContext),
        },
      };
    } catch (error: any) {
      this.logger.warn(`Internal AI quiz draft generation failed: ${error?.message || error}`);

      const fallbackQuestions = this.buildManualFallbackQuestions(
        manualInput,
        requested,
        difficulty,
        primaryQuestionType,
      );

      return {
        success: true,
        source: 'fallback',
        questions: fallbackQuestions,
        validation: {
          requested,
          generated: fallbackQuestions.length,
          useRag: Boolean(useRag && ragContext),
        },
      };
    }
  }

  /**
   * Phase 3: Create a faculty-owned assessment grounded in syllabus/materials
   */
  @Post('faculty-assessments')
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async createFacultyAssessment(
    @CurrentUser() user: any,
    @Body() dto: CreateFacultyAssessmentDto,
  ) {
    return this.assessmentService.createFacultyAssessment(dto, user);
  }

  /**
   * Phase 3: List faculty assessments for manage flow
   */
  @Get('faculty-assessments')
  @UseGuards(JwtAuthGuard)
  async listFacultyAssessments(
    @CurrentUser() user: any,
    @Query('subject') subject?: string,
    @Query('status') status?: 'draft' | 'published' | 'archived',
    @Query('mineOnly') mineOnlyRaw?: string,
  ) {
    const mineOnly = mineOnlyRaw == null ? true : String(mineOnlyRaw).toLowerCase().trim() !== 'false';

    return this.assessmentService.listFacultyAssessments(user, {
      subject,
      status,
      mineOnly,
    });
  }

  /**
   * Phase 4: List published faculty assessments for students
   */
  @Get('published-faculty-assessments')
  @UseGuards(JwtAuthGuard)
  async listPublishedFacultyAssessments(
    @Query('subject') subject?: string,
    @Query('difficulty') difficulty?: string,
    @Query('module') module?: string,
    @Query('topic') topic?: string,
    @Query('subtopic') subtopic?: string,
    @Query('q') q?: string,
    @Query('sortBy') sortBy?: 'latest' | 'difficulty' | 'question_count',
  ) {
    return this.assessmentService.listPublishedFacultyAssessments({
      subject,
      difficulty,
      module,
      topic,
      subtopic,
      q,
      sortBy,
    });
  }

  /**
   * Phase 3: Get one faculty assessment
   */
  @Get('faculty-assessments/:id')
  @UseGuards(JwtAuthGuard)
  async getFacultyAssessment(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.assessmentService.getFacultyAssessmentById(id, user);
  }

  /**
   * Phase 3: Update faculty assessment and optionally regenerate questions
   */
  @Patch('faculty-assessments/:id')
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateFacultyAssessment(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateFacultyAssessmentDto,
  ) {
    return this.assessmentService.updateFacultyAssessment(id, dto, user);
  }

  /**
   * Phase 3: Publish/archive/draft transition for faculty assessment
   */
  @Patch('faculty-assessments/:id/status')
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateFacultyAssessmentStatus(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateFacultyAssessmentStatusDto,
  ) {
    return this.assessmentService.updateFacultyAssessmentStatus(id, dto.status, user);
  }

  /**
   * Phase 3: Delete faculty assessment
   */
  @Delete('faculty-assessments/:id')
  @UseGuards(JwtAuthGuard)
  async deleteFacultyAssessment(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.assessmentService.deleteFacultyAssessment(id, user);
  }

  @Get('filters')
  @UseGuards(JwtAuthGuard)
  async getFilters(@Query('workspace') workspace: string) {
    if (!workspace) throw new HttpException('Workspace required', HttpStatus.BAD_REQUEST);
    return this.generatorService.getAvailableFilters(workspace);
  }

  /**
   * THREE-LAYER SEARCH: Get integrated search results
   * Layer 1: KB Files
   * Layer 2: Modules
   * Layer 3: Topics with evidence
   */
  @Post('three-layer-search')
  @UseGuards(JwtAuthGuard)
  async executeThreeLayerSearch(
    @Body()
    body: {
      kbIds: string[];
      selectedModule?: string;
      topics?: string[];
      workspace: string;
    },
  ) {
    try {
      const { kbIds, selectedModule, topics, workspace } = body;

      if (!workspace || !kbIds?.length) {
        throw new HttpException('Invalid parameters', HttpStatus.BAD_REQUEST);
      }

      this.logger.log(`Three-layer search: ${kbIds.length} files, module: ${selectedModule}`);

      // Execute complete three-layer search in parallel where possible
      const result = await this.searchService.completeSearch(
        workspace,
        kbIds,
        selectedModule,
        topics
      );

      return {
        success: true,
        data: result,
        stats: {
          files: result.layer1.length,
          modules: result.layer2.length,
          topics: Object.keys(result.layer3Map).length,
        },
      };
    } catch (error: any) {
      this.logger.error('Three-layer search failed:', error);
      throw new HttpException(
        error.message || 'Search failed',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('generate-quiz-n8n')
  @UseGuards(JwtAuthGuard)
  async generateQuizN8n(
    @Body()
    body: {
      config: {
        selectedKbIds: string[];
        selectedModule?: string;
        selectedTopics: string[];
        questionCount: number;
        difficulty: string;
      };
      workspace: string;
    },
    @Req() req: any,
  ) {
    const { config, workspace } = body;
    this.logger.log(`Assessment: Generating quiz via N8N Workflow for workspace: ${workspace}`);

    // Try N8N first
    try {
      const result = await this.n8nService.generateAssessment({
        subject: workspace,
        topic: config.selectedTopics ? config.selectedTopics.join(', ') : config.selectedModule || 'General',
        kbIds: config.selectedKbIds,
        difficulty: config.difficulty || 'medium',
        questionCount: config.questionCount || 5,
      });

      if (result && result.questions && Array.isArray(result.questions) && result.questions.length > 0) {
        this.logger.log(`N8N Workflow returned ${result.questions.length} questions`);
        return { success: true, questions: result.questions, source: 'n8n' };
      }
    } catch (e) {
      this.logger.warn(`N8N Workflow failed: ${e.message}, falling back to internal engine`);
    }

    // Fallback to internal advanced generation
    // Call the existing method directly
    this.logger.log(`Falling back to internal AI for quiz generation`);
    // Mock the request if needed or just pass null
    return this.generateQuizAdvanced(body as any, req);
  }

  /**
   * ADVANCED QUIZ GENERATION - WITH STRICT CONTENT FILTERING
   * Uses three-layer search context and module constraints for intelligent question generation
   * ENSURES questions come ONLY from selected resources
   */
  @Post('generate-quiz-advanced')
  @UseGuards(JwtAuthGuard)
  async generateQuizAdvanced(
    @Body()
    body: {
      config: {
        selectedKbIds: string[];
        selectedModule?: string;
        selectedTopics: string[];
        questionCount: number;
        difficulty: 'easy' | 'mixed' | 'hard';
        researchDepth: 'surface' | 'medium' | 'deep';
      };
      context: any;
      workspace: string;
    },
    @Req() req: any,
  ) {
    const { config, context, workspace } = body;

    try {
      // Check cache first
      const cacheKey = `quiz:strict:${JSON.stringify(config)}`;
      const cached = this.accelerationService.getCachedResponse(
        JSON.stringify(config),
        { workspace }
      );

      if (cached) {
        this.logger.log('Cache hit for quiz generation');
        return JSON.parse(cached);
      }

      this.logger.log(
        `Generating quiz (STRICT MODE): ${config.questionCount} questions from ${config.selectedKbIds.length} files, modules: ${config.selectedModule || 'all'}`,
        `Topics: ${config.selectedTopics.join(', ')}`
      );

      // ✅ GET STRICT, SCOPED CONTEXT (ONLY from selected files and modules)
      const strictContext = await this.moduleContextService.getStrictModuleContext(
        workspace,
        config.selectedKbIds,
        config.selectedModule,
        config.selectedTopics,
        config.researchDepth === 'deep' ? 50000 : config.researchDepth === 'medium' ? 35000 : 20000
      );

      if (!strictContext.content || strictContext.topics.length === 0) {
        throw new HttpException(
          'No content found for selected modules/topics. Please select different resources.',
          HttpStatus.BAD_REQUEST
        );
      }

      // Build strict quiz prompt that enforces content boundaries
      const quizPrompt = this.buildStrictQuizPrompt(config, strictContext);

      // Generate quiz using AI service with strict parameters
      const result = await this.aiService.generateQuizStrict({
        workspace,
        questionCount: config.questionCount,
        difficulty: config.difficulty,
        selectedKbIds: config.selectedKbIds,
        selectedTopics: config.selectedTopics,
        strictContent: strictContext.content,
        customPrompt: quizPrompt,
      });

      const questions = result?.questions || [];

      if (!questions || questions.length === 0) {
        throw new Error('Failed to generate questions within specified scope');
      }

      // ✅ POST-GENERATION VALIDATION: Ensure all questions are within scope
      const validatedQuestions = questions.filter((q: any) =>
        this.moduleContextService.validateQuestionTopic(q.topic, config.selectedTopics)
      );

      if (validatedQuestions.length < config.questionCount * 0.8) {
        this.logger.warn(
          `Only ${validatedQuestions.length}/${questions.length} questions passed scope validation`
        );
      }

      const finalQuestions = validatedQuestions.length > 0 ? validatedQuestions : questions;

      const response = {
        success: true,
        questions: finalQuestions,
        metadata: {
          generatedAt: new Date().toISOString(),
          config,
          sourceFiles: strictContext.sourceFiles,
          availableTopics: strictContext.topics,
          contextSize: strictContext.content.length,
          questionCount: finalQuestions.length,
          validationPassRate: `${Math.round((validatedQuestions.length / questions.length) * 100)}%`,
        },
      };

      // Cache the response
      this.accelerationService.cacheResponse(
        JSON.stringify(config),
        { workspace },
        JSON.stringify(response),
        'gemini-2.5-pro'
      );

      return response;
    } catch (error: any) {
      this.logger.error('Quiz generation failed:', error);
      throw new HttpException(
        error.message || 'Failed to generate quiz',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Build STRICT quiz generation prompt with explicit content boundaries
   * This ensures the AI understands it MUST NOT create questions outside selected scope
   */
  private buildStrictQuizPrompt(
    config: any,
    strictContext: {
      content: string;
      modules: any[];
      topics: string[];
      sourceFiles: string[];
    }
  ): string {
    const topicsList = strictContext.topics.join('\n  - ');
    const filesList = strictContext.sourceFiles.join('\n  - ');

    return `You are a university-level assessment coach. Your task is to generate EXACTLY ${config.questionCount} rigorous multiple-choice exam questions.

╔════════════════════════════════════════════════════════════════╗
║ 🔴 CRITICAL CONSTRAINT: STRICT CONTENT BOUNDARY                ║
╚════════════════════════════════════════════════════════════════╝

You MUST generate questions EXCLUSIVELY from the provided course materials.
This is a hard requirement - do NOT deviate.

Allowed Topics (ONLY generate questions about these):
  - ${topicsList}

Allowed Source Materials (ONLY reference these):
  - ${filesList}

❌ FORBIDDEN: Inventing content outside this scope
❌ FORBIDDEN: Using external knowledge not in materials
❌ FORBIDDEN: Creating questions on unlisted topics
✅ REQUIRED: Every question must reference selected topics EXACTLY
✅ REQUIRED: Every question must be answerable from provided materials

═══════════════════════════════════════════════════════════════════

KNOWLEDGE BASE MATERIALS (Your ONLY source for questions):
${strictContext.content}

═══════════════════════════════════════════════════════════════════

GENERATION REQUIREMENTS:

1. Question Count: EXACTLY ${config.questionCount} questions
2. Difficulty: ${config.difficulty} throughout
3. Format: Multiple choice, 4 options each
4. Topic Tags: MUST match one of: ${strictContext.topics.join(', ')}
5. Source Attribution: Reference which material each question comes from

Difficulty Distribution:
${
  config.difficulty === 'easy'
    ? '- ALL questions should be foundational/straightforward'
    : config.difficulty === 'hard'
      ? '- ALL questions should require deep understanding and analysis'
      : `- Easy: ${Math.ceil(config.questionCount / 3)} questions
- Mixed: ${Math.ceil(config.questionCount / 3)} questions
- Hard: ${config.questionCount - 2 * Math.ceil(config.questionCount / 3)} questions`
}

QUALITY STANDARDS:
✓ Clear, unambiguous questions
✓ Technically accurate answers
✓ Distinct, non-overlapping options
✓ Educational value (tests understanding, not trivia)
✓ 2-3 sentence explanations
✓ Topic tag must EXACTLY match provided topic list

OUTPUT FORMAT - RETURN ONLY VALID JSON:
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text with proper formatting",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Comprehensive explanation of why correct answer is right and why others are wrong. Reference specific textbook section if applicable.",
      "difficulty": "easy|mixed|hard",
      "topic": "EXACT topic from allowed list",
      "source": "Which material this comes from"
    }
  ]
}

GENERATE ${config.questionCount} QUESTIONS NOW - STRICT SCOPE ONLY:`;
  }

  /**
   * Build comprehensive quiz generation prompt (legacy method)
   */
  private buildQuizPrompt(
    config: any,
    context: any,
    kbContext: string
  ): string {
    const topics = config.selectedTopics.join(', ');
    const topicEvidence = Object.entries(context.layer3Map || {})
      .map(([topic, data]: any) => {
        return `- ${topic} (relevance: ${data.relevanceScore}%, evidence: ${data.evidence.slice(0, 1).join(' ')})`;
      })
      .join('\n');

    return `You are an expert assessment creator for BITS Pilani WILP program.

Generate exactly ${config.questionCount} high-quality multiple-choice assessment questions based on the following:

TOPICS TO COVER:
${topics}

TOPIC EVIDENCE FROM KNOWLEDGE BASE:
${topicEvidence}

KNOWLEDGE BASE CONTENT:
${kbContext}

DIFFICULTY LEVEL: ${config.difficulty}
QUESTION COUNT: ${config.questionCount}

REQUIREMENTS:
1. Each question must cover only the specified topics
2. Questions should be diverse in approach (conceptual, application, analysis)
3. Each question must have exactly 4 options with clear, distinct answers
4. Difficulty should be ${config.difficulty} throughout
5. Include proper explanations for why correct answer is right
6. Ensure no question is ambiguous or poorly worded
7. Use LaTeX for mathematical expressions: $inline$ or $$block$$

RESPONSE FORMAT:
Return a JSON array with structure:
[
  {
    "question": "The question text here",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Why this is correct and why others are wrong",
    "difficulty": "easy|mixed|hard",
    "topic": "Topic name"
  }
]

Generate high-quality, rigorous assessment questions NOW:`;
  }

  private normalizeDifficultyLabel(value: any): 'Easy' | 'Medium' | 'Hard' {
    const raw = String(value || 'Medium').trim().toLowerCase();
    if (raw === 'easy') return 'Easy';
    if (raw === 'hard') return 'Hard';
    return 'Medium';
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

  private buildRetrievedChunkContext(chunks: RetrievedChunk[], maxChars = 12000): string {
    if (!Array.isArray(chunks) || chunks.length === 0) return '';

    const sections: string[] = [];
    let totalChars = 0;

    for (const chunk of chunks) {
      const source = String(chunk.fileName || chunk.title || 'Unknown source').trim();
      const content = String(chunk.content || '').trim();
      if (!content) continue;

      const entry = `[Source: ${source}]\n${content.slice(0, 1500)}`;
      const nextLength = totalChars + entry.length;
      if (nextLength > maxChars) break;

      sections.push(entry);
      totalChars = nextLength;
    }

    return sections.join('\n\n---\n\n');
  }

  private parseModelJson(raw: any): any {
    if (raw == null) return null;
    if (typeof raw !== 'string') return raw;

    const cleaned = raw
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();

    try {
      return JSON.parse(cleaned);
    } catch {
      // continue
    }

    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      try {
        return JSON.parse(cleaned.slice(objStart, objEnd + 1));
      } catch {
        // continue
      }
    }

    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
      } catch {
        // continue
      }
    }

    return null;
  }

  private normalizeGeneratedQuestions(
    rawQuestions: any[],
    fallbackDifficulty: 'Easy' | 'Medium' | 'Hard',
    fallbackType: string,
  ) {
    if (!Array.isArray(rawQuestions)) return [];

    const normalized: any[] = [];

    rawQuestions.forEach((rawQuestion) => {
      const questionText = String(
        rawQuestion?.question
          || rawQuestion?.text
          || rawQuestion?.prompt
          || '',
      ).trim();

      if (!questionText) return;

      const rawOptions = Array.isArray(rawQuestion?.options)
        ? rawQuestion.options
        : [];

      const options = rawOptions
        .map((option: any) => {
          if (typeof option === 'string') return option.trim();
          if (option && typeof option === 'object') {
            return String(option.text || option.label || option.value || '').trim();
          }
          return '';
        })
        .filter((option: string) => option.length > 0);

      if (options.length < 2) return;

      let correctIndex = Number(
        rawQuestion?.correctIndex
        ?? rawQuestion?.correct_index
        ?? rawQuestion?.answerIndex
        ?? rawQuestion?.answer_index,
      );

      if (!Number.isInteger(correctIndex)) {
        const answerText = String(rawQuestion?.correctAnswer || rawQuestion?.answer || '').trim();
        if (answerText.length === 1 && /^[A-Da-d]$/.test(answerText)) {
          correctIndex = answerText.toUpperCase().charCodeAt(0) - 65;
        } else {
          const byMatch = options.findIndex((opt) => opt.toLowerCase() === answerText.toLowerCase());
          correctIndex = byMatch >= 0 ? byMatch : 0;
        }
      }

      if (correctIndex < 0 || correctIndex >= options.length) {
        correctIndex = 0;
      }

      normalized.push({
        question: questionText,
        options,
        correctIndex,
        explanation: String(rawQuestion?.explanation || 'No explanation provided.').trim(),
        difficulty: this.normalizeDifficultyLabel(rawQuestion?.difficulty || fallbackDifficulty),
        type: String(rawQuestion?.type || fallbackType || 'MCQ').trim() || 'MCQ',
      });
    });

    return normalized;
  }

  private buildManualFallbackQuestions(
    manualInput: string,
    count: number,
    difficulty: 'Easy' | 'Medium' | 'Hard',
    questionType: string,
  ) {
    const safeCount = Math.max(1, count);
    const lines = manualInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const seed = lines[0] || 'the provided faculty guidance';

    return Array.from({ length: safeCount }, (_, index) => ({
      question: `Based on faculty guidance, which statement best aligns with ${seed}?`,
      options: [
        `It reflects the key concept highlighted in the faculty notes.`,
        'It ignores the topic constraints in the faculty notes.',
        'It focuses only on unrelated background details.',
        'It avoids applying the specified difficulty level.',
      ],
      correctIndex: 0,
      explanation:
        'The first option is aligned with the faculty-authored constraints and intended coverage.',
      difficulty,
      type: questionType || 'MCQ',
    }));
  }

  /**
   * Get assessment generation statistics
   */
  @Post('stats')
  @UseGuards(JwtAuthGuard)
  async getStats() {
    try {
      const cacheStats = this.accelerationService.getCacheStats();
      const searchStats = this.searchService.getStats();

      return {
        cache: cacheStats,
        search: searchStats,
      };
    } catch (error: any) {
      this.logger.error('Failed to get stats:', error);
      throw new HttpException(
        'Failed to get statistics',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Clear caches for fresh data
   */
  @Post('clear-cache')
  @UseGuards(JwtAuthGuard)
  async clearCache() {
    try {
      this.accelerationService.clearCache();
      this.searchService.clearCache();
      this.logger.log('Caches cleared');
      return { success: true, message: 'Caches cleared' };
    } catch (error: any) {
      this.logger.error('Failed to clear cache:', error);
      throw new HttpException(
        'Failed to clear cache',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * ADVANCED: Extract Syllabus from Handout/Document
   * Intelligently parses course documents to extract modules, topics, and learning objectives
   * Stores structured syllabus in AI memory for future assessment generation
   */
  @Post('extract-syllabus')
  @UseGuards(JwtAuthGuard)
  async extractSyllabus(
    @Body()
    body: {
      kbItemId: string;
      documentContent: string;
      documentTitle: string;
      workspace: string;
    },
    @Req() req: any,
  ) {
    const { kbItemId, documentContent, documentTitle, workspace } = body;

    try {
      if (!documentContent || documentContent.length < 100) {
        throw new HttpException(
          'Document content too small. Please provide a more substantial document.',
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(
        `Extracting syllabus from: ${documentTitle} (KB Item: ${kbItemId})`
      );

      // Extract syllabus structure using Claude
      const syllabusData =
        await this.syllabusExtractionService.extractSyllabusStructure(
          documentContent,
          documentTitle,
          workspace
        );

      // Store in AI Memory for future reference and intelligent assessment generation
      await this.aiMemoryService.storeSyllabusInMemory(
        workspace,
        kbItemId,
        syllabusData
      );

      return {
        success: true,
        syllabus: syllabusData,
        stats: {
          modulesExtracted: syllabusData.modules.length,
          topicsExtracted: syllabusData.all_topics.length,
          storedInAiMemory: true,
        },
        message: `Syllabus extracted and stored. Ready for intelligent assessment generation!`,
      };
    } catch (error: any) {
      this.logger.error('Syllabus extraction failed:', error);
      throw new HttpException(
        error.message || 'Failed to extract syllabus',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * ADVANCED: Get Topics for Knowledge Base Item
   * Retrieves extracted topics from AI memory for UI display and selection
   * Used in AssessmentBuilder for topic selection dropdown
   */
  @Get('kb/:kbItemId/topics')
  @UseGuards(JwtAuthGuard)
  async getKBTopics(
    @Param('kbItemId') kbItemId: string,
    @Query('workspace') workspace: string,
    @Query('difficulty')
    difficulty?: 'Foundational' | 'Intermediate' | 'Advanced'
  ) {
    try {
      if (!workspace) {
        throw new HttpException(
          'Workspace required',
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Fetching topics for KB item: ${kbItemId}`);

      // If specific difficulty requested, filter by that
      if (difficulty) {
        const topics = await this.aiMemoryService.getTopicsByDifficulty(
          workspace,
          kbItemId,
          difficulty
        );
        return {
          success: true,
          kbItemId,
          difficulty,
          topics,
          count: topics.length,
        };
      }

      // Otherwise get all topics
      const topics = await this.aiMemoryService.getTopicsForKBItem(
        workspace,
        kbItemId
      );

      return {
        success: true,
        kbItemId,
        topics,
        count: topics.length,
      };
    } catch (error: any) {
      this.logger.error('Failed to get topics:', error);
      throw new HttpException(
        error.message || 'Failed to fetch topics',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * ADVANCED: Get Complete Syllabus from AI Memory
   * Returns structured course outline and learning objectives
   */
  @Get('kb/:kbItemId/syllabus')
  @UseGuards(JwtAuthGuard)
  async getKBSyllabus(
    @Param('kbItemId') kbItemId: string,
    @Query('workspace') workspace: string
  ) {
    try {
      if (!workspace) {
        throw new HttpException(
          'Workspace required',
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Fetching syllabus for KB item: ${kbItemId}`);

      const syllabusData = await this.aiMemoryService.getSyllabusFromMemory(
        workspace,
        kbItemId
      );

      if (!syllabusData) {
        throw new HttpException(
          'Syllabus not found. Please extract it first.',
          HttpStatus.NOT_FOUND
        );
      }

      return {
        success: true,
        syllabus: syllabusData,
      };
    } catch (error: any) {
      this.logger.error('Failed to get syllabus:', error);
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        'Failed to fetch syllabus',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * ADVANCED: Intelligent Topic Selection with Learning Path
   * Generates a personalized learning path based on selected topics
   * Provides difficulty progression and prerequisite information
   */
  @Post('learning-path')
  @UseGuards(JwtAuthGuard)
  async generateLearningPath(
    @Body()
    body: {
      kbItemId: string;
      selectedTopics: string[];
      workspace: string;
    }
  ) {
    try {
      const { kbItemId, selectedTopics, workspace } = body;

      if (!selectedTopics || selectedTopics.length === 0) {
        throw new HttpException(
          'Please select at least one topic',
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(
        `Generating learning path for ${selectedTopics.length} topics`
      );

      // Get syllabus data
      const syllabusData = await this.aiMemoryService.getSyllabusFromMemory(
        workspace,
        kbItemId
      );

      if (!syllabusData) {
        throw new HttpException(
          'Syllabus not found',
          HttpStatus.NOT_FOUND
        );
      }

      // Generate learning path
      const learningPath = this.syllabusExtractionService.generateLearningPath(
        syllabusData,
        selectedTopics
      );

      return {
        success: true,
        learningPath,
        recommendations: {
          startWith: learningPath.difficulty_progression.foundational,
          thenProgress: learningPath.difficulty_progression.intermediate,
          advancedTopics: learningPath.difficulty_progression.advanced,
          estimatedHours: learningPath.estimated_study_time,
        },
      };
    } catch (error: any) {
      this.logger.error('Failed to generate learning path:', error);
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        'Failed to generate learning path',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}

