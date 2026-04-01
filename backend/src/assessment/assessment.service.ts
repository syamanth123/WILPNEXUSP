import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { AiService } from '../ai/ai.service';
import {
  FACULTY_ASSESSMENT_STATUSES,
  FacultyAssessmentStatus,
  ManualQuestionDto,
} from './dto/create-faculty-assessment.dto';
import { CreateFacultyAssessmentDto } from './dto/create-faculty-assessment.dto';
import { UpdateFacultyAssessmentDto } from './dto/update-faculty-assessment.dto';

type FacultyRole = 'student' | 'faculty' | 'admin' | 'ta' | 'mentor' | 'moderator' | 'other';

type FacultyAssessmentFilters = {
  subject?: string;
  status?: FacultyAssessmentStatus;
  mineOnly?: boolean;
};

type PublishedFacultyAssessmentFilters = {
  subject?: string;
  difficulty?: string;
  module?: string;
  topic?: string;
  subtopic?: string;
  q?: string;
  sortBy?: 'latest' | 'difficulty' | 'question_count';
};

type AuthUser = {
  email: string;
  role?: string;
  name?: string;
};

type NormalizedManualQuestion = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export interface AssessmentOptions {
  subject?: string;
  chapter?: string;
  topic?: string;
  difficulty: string;
  questionCount: number;
  questionTypes: string[]; // e.g., ['MCQ', 'TrueFalse']
  sourceFileIds?: string[]; // specific KB files
}

type AssessmentAttemptCompletion = {
  score: number;
  total_questions: number;
  percentage: number;
  recommendation_level?: string;
  quiz_result_id?: string;
};

@Injectable()
export class AssessmentService {
  private readonly logger = new Logger(AssessmentService.name);
  private _chapterCache: Map<string, any>;
  private _contextCache: Map<string, any>;

  constructor(
    @Inject('PG_POOL') private readonly pool: Pool,
    private readonly aiService: AiService,
  ) {}

  async onModuleInit() {
    await this.ensureFacultyAssessmentTables();
    await this.ensureAssessmentAttemptTable();
  }

  private norm(v: any) {
    return String(v || '').toLowerCase().trim();
  }

  private normalizeText(value: unknown): string {
    return String(value || '').trim();
  }

  private normalizeTopicLabel(value: unknown): string {
    return this.normalizeText(value)
      .replace(/^[-*\d.\s]+/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  private parseMaybeJson<T = any>(value: unknown): T | null {
    if (value == null) return null;
    if (typeof value === 'object') return value as T;
    if (typeof value !== 'string') return null;

    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return null;
    }
  }

  private toStringList(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value
        .map((item) => this.normalizeTopicLabel(item))
        .filter((item) => item.length > 0);
    }

    const parsed = this.parseMaybeJson<any>(value);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => this.normalizeTopicLabel(item))
        .filter((item) => item.length > 0);
    }

    const text = this.normalizeText(value);
    if (!text) return [];

    return text
      .split(/\n+/)
      .map((line) => this.normalizeTopicLabel(line))
      .filter((line) => line.length > 0);
  }

  private extractChapterNames(row: any): string[] {
    const labels = new Set<string>();

    this.toStringList(row?.chapters).forEach((item) => labels.add(item));

    const structures = [row?.chapters_structure, row?.syllabus_modules]
      .map((value) => this.parseMaybeJson<any>(value) || value)
      .filter(Boolean);

    for (const structure of structures) {
      const chapterArray = Array.isArray(structure?.chapters)
        ? structure.chapters
        : Array.isArray(structure?.modules)
          ? structure.modules
          : Array.isArray(structure)
            ? structure
            : [];

      for (const chapter of chapterArray) {
        const label = this.normalizeTopicLabel(
          chapter?.name || chapter?.title || chapter?.module_name || chapter?.id,
        );
        if (label.length > 0) {
          labels.add(label);
        }
      }
    }

    return Array.from(labels);
  }

  private chapterMatches(candidate: unknown, selectedChapter: string): boolean {
    const chapter = this.norm(selectedChapter);
    const value = this.norm(candidate);
    if (!chapter || !value) return false;
    return value === chapter || value.includes(chapter) || chapter.includes(value);
  }

  private extractTopicsForChapter(row: any, chapter: string): string[] {
    const topics = new Set<string>();

    const structures = [row?.chapters_structure, row?.syllabus_modules]
      .map((value) => this.parseMaybeJson<any>(value) || value)
      .filter(Boolean);

    for (const structure of structures) {
      const chapterArray = Array.isArray(structure?.chapters)
        ? structure.chapters
        : Array.isArray(structure?.modules)
          ? structure.modules
          : Array.isArray(structure)
            ? structure
            : [];

      for (const chapterNode of chapterArray) {
        const chapterLabel =
          chapterNode?.name || chapterNode?.title || chapterNode?.module_name || chapterNode?.id;
        if (!this.chapterMatches(chapterLabel, chapter)) continue;

        const directTopics = Array.isArray(chapterNode?.topics) ? chapterNode.topics : [];
        const directSubtopics = Array.isArray(chapterNode?.subtopics) ? chapterNode.subtopics : [];

        for (const topic of directTopics) {
          const label = this.normalizeTopicLabel(topic?.name || topic?.title || topic);
          if (label.length > 0) topics.add(label);
        }

        for (const subtopic of directSubtopics) {
          const label = this.normalizeTopicLabel(subtopic?.name || subtopic?.title || subtopic);
          if (label.length > 0) topics.add(label);
        }
      }
    }

    return Array.from(topics);
  }

  private normalizeRole(v: any): FacultyRole {
    const role = this.norm(v);
    if (role === 'student') return 'student';
    if (role === 'faculty') return 'faculty';
    if (role === 'admin') return 'admin';
    if (role === 'ta') return 'ta';
    if (role === 'mentor') return 'mentor';
    if (role === 'moderator') return 'moderator';
    return 'other';
  }

  private isFacultyLike(role: FacultyRole): boolean {
    return role === 'faculty' || role === 'admin' || role === 'ta' || role === 'mentor' || role === 'moderator';
  }

  private canManageAssessment(row: { created_by?: string }, user: AuthUser): boolean {
    const role = this.normalizeRole(user.role);
    if (role === 'admin') return true;
    return this.norm(row.created_by) === this.norm(user.email);
  }

  private normalizeStatus(status?: string): FacultyAssessmentStatus {
    const normalized = this.norm(status || 'draft');
    if (FACULTY_ASSESSMENT_STATUSES.includes(normalized as FacultyAssessmentStatus)) {
      return normalized as FacultyAssessmentStatus;
    }
    return 'draft';
  }

  private normalizeDifficultyLabel(value?: string): 'Easy' | 'Medium' | 'Hard' {
    const normalized = this.norm(value || 'medium');
    if (normalized === 'easy') return 'Easy';
    if (normalized === 'hard') return 'Hard';
    return 'Medium';
  }

  private normalizeQuestionTypes(questionTypes?: string[]): string[] {
    const values = Array.isArray(questionTypes) ? questionTypes : [];
    const normalized = values
      .map((v) => String(v || '').trim())
      .filter((v) => v.length > 0);

    if (normalized.length === 0) return ['MCQ'];
    return Array.from(new Set(normalized));
  }

  private indexedKbWhereClause(alias = 'kb'): string {
    return `(
      LOWER(COALESCE(${alias}.processing_status, '')) IN ('indexed', 'processed')
      OR (
        COALESCE(${alias}.processing_status, '') = ''
        AND ${alias}.parse_status IN ('completed', 'cached')
      )
    )`;
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
  }

  private async ensureFacultyAssessmentTables() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS faculty_assessments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(200) NOT NULL,
        description TEXT DEFAULT '',
        subject VARCHAR(120) NOT NULL,
        module VARCHAR(180) NOT NULL,
        topic VARCHAR(180) NOT NULL,
        subtopic VARCHAR(180) NOT NULL,
        difficulty VARCHAR(20) NOT NULL DEFAULT 'Medium',
        question_count INT NOT NULL DEFAULT 10,
        question_types TEXT[] NOT NULL DEFAULT ARRAY['MCQ'],
        time_limit_minutes INT NOT NULL DEFAULT 30,
        instructions TEXT DEFAULT '',
        source_file_ids TEXT[] NOT NULL DEFAULT '{}',
        source_file_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
        grounding_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
        generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(20) NOT NULL DEFAULT 'draft',
        created_by VARCHAR(200) NOT NULL,
        created_by_role VARCHAR(50) NOT NULL DEFAULT 'faculty',
        published_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS source_file_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS grounding_summary JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'draft';
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS created_by VARCHAR(200);
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS created_by_role VARCHAR(50) NOT NULL DEFAULT 'faculty';
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
      ALTER TABLE faculty_assessments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

      UPDATE faculty_assessments
      SET created_by = COALESCE(NULLIF(created_by, ''), 'unknown@system.local')
      WHERE created_by IS NULL OR created_by = '';

      ALTER TABLE faculty_assessments ALTER COLUMN created_by SET DEFAULT 'unknown@system.local';

      CREATE INDEX IF NOT EXISTS idx_faculty_assessment_subject ON faculty_assessments(subject);
      CREATE INDEX IF NOT EXISTS idx_faculty_assessment_status ON faculty_assessments(status);
      CREATE INDEX IF NOT EXISTS idx_faculty_assessment_creator ON faculty_assessments(created_by, created_at DESC);

      CREATE TABLE IF NOT EXISTS faculty_assessment_questions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        assessment_id UUID NOT NULL REFERENCES faculty_assessments(id) ON DELETE CASCADE,
        question_text TEXT NOT NULL,
        explanation TEXT DEFAULT '',
        sort_order INT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS faculty_assessment_options (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        question_id UUID NOT NULL REFERENCES faculty_assessment_questions(id) ON DELETE CASCADE,
        option_text TEXT NOT NULL,
        is_correct BOOLEAN NOT NULL DEFAULT FALSE,
        sort_order INT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_faculty_question_assessment ON faculty_assessment_questions(assessment_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_faculty_option_question ON faculty_assessment_options(question_id, sort_order);
    `);
  }

  private async ensureAssessmentAttemptTable() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS assessment_attempts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        student_email VARCHAR(255) NOT NULL,
        subject VARCHAR(120) NOT NULL,
        chapter VARCHAR(180),
        subtopic VARCHAR(180),
        difficulty VARCHAR(30) NOT NULL DEFAULT 'Medium',
        question_count INT NOT NULL DEFAULT 5,
        question_types TEXT[] NOT NULL DEFAULT ARRAY['MCQ'],
        source_file_ids TEXT[] NOT NULL DEFAULT '{}',
        status VARCHAR(30) NOT NULL DEFAULT 'started',
        generated_question_count INT NOT NULL DEFAULT 0,
        score INT,
        total_questions INT,
        percentage NUMERIC(5, 2),
        recommendation_level VARCHAR(50),
        quiz_result_id UUID,
        failure_reason TEXT,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS chapter VARCHAR(180);
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS subtopic VARCHAR(180);
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS question_types TEXT[] NOT NULL DEFAULT ARRAY['MCQ'];
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS source_file_ids TEXT[] NOT NULL DEFAULT '{}';
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS generated_question_count INT NOT NULL DEFAULT 0;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS score INT;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS total_questions INT;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS percentage NUMERIC(5, 2);
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS recommendation_level VARCHAR(50);
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS quiz_result_id UUID;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS failure_reason TEXT;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

      CREATE INDEX IF NOT EXISTS idx_assessment_attempts_student ON assessment_attempts(student_email, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_assessment_attempts_status ON assessment_attempts(status, created_at DESC);
    `);
  }

  private async createAssessmentAttempt(options: AssessmentOptions, userEmail?: string): Promise<string | null> {
    const safeEmail = this.normalizeText(userEmail);
    if (!safeEmail) return null;

    try {
      this.logger.log(
        `Creating assessment attempt for ${safeEmail} subject=${options.subject} chapter=${options.chapter || 'none'} subtopic=${options.topic || 'none'} files=${options.sourceFileIds?.length || 0}`,
      );

      const res = await this.pool.query(
        `
        INSERT INTO assessment_attempts (
          student_email,
          subject,
          chapter,
          subtopic,
          difficulty,
          question_count,
          question_types,
          source_file_ids,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8::text[], 'started')
        RETURNING id
        `,
        [
          safeEmail,
          options.subject,
          options.chapter || null,
          options.topic || null,
          options.difficulty,
          options.questionCount,
          options.questionTypes,
          options.sourceFileIds || [],
        ],
      );

      const attemptId = res.rows[0]?.id || null;
      if (attemptId) {
        this.logger.log(`Assessment attempt created id=${attemptId}`);
      }
      return attemptId;
    } catch (error: any) {
      this.logger.warn(`Failed to create assessment attempt: ${error?.message || error}`);
      return null;
    }
  }

  private async markAssessmentAttemptFailed(attemptId: string | null, reason: string) {
    if (!attemptId) return;
    await this.pool.query(
      `
      UPDATE assessment_attempts
      SET status = 'failed',
          failure_reason = $2,
          updated_at = NOW()
      WHERE id = $1
      `,
      [attemptId, reason],
    );
  }

  private async markAssessmentAttemptGenerated(attemptId: string | null, generatedCount: number) {
    if (!attemptId) return;
    await this.pool.query(
      `
      UPDATE assessment_attempts
      SET status = 'generated',
          generated_question_count = $2,
          updated_at = NOW()
      WHERE id = $1
      `,
      [attemptId, generatedCount],
    );
  }

  private normalizeManualQuestions(rawQuestions: ManualQuestionDto[]): NormalizedManualQuestion[] {
    if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
      throw new BadRequestException('At least one question is required');
    }

    return rawQuestions.map((raw, idx) => {
      const question = String(raw?.question || '').trim();
      if (question.length < 3) {
        throw new BadRequestException(`Question ${idx + 1} must be at least 3 characters`);
      }

      const options = Array.isArray(raw?.options)
        ? raw.options
            .map((opt) => String(opt?.text || '').trim())
            .filter((opt) => opt.length > 0)
        : [];

      if (options.length < 2) {
        throw new BadRequestException(`Question ${idx + 1} must have at least 2 options`);
      }

      const correctIndex = Number(raw?.correct_index);
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        throw new BadRequestException(`Question ${idx + 1} has an invalid correct answer selection`);
      }

      return {
        question,
        options,
        correctIndex,
        explanation: String(raw?.explanation || '').trim(),
      };
    });
  }

  private toGeneratedQuestionPayload(
    questions: NormalizedManualQuestion[],
    difficulty: string,
  ) {
    return questions.map((q) => ({
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation || 'No explanation provided.',
      difficulty,
      type: 'MCQ',
    }));
  }

  private ensureAssessmentCanBePublished(assessment: any) {
    const missingFields: string[] = [];

    if (!this.normalizeText(assessment?.title)) missingFields.push('title');
    if (!this.normalizeText(assessment?.subject)) missingFields.push('subject');
    if (!this.normalizeText(assessment?.module)) missingFields.push('module');
    if (!this.normalizeText(assessment?.topic)) missingFields.push('topic');
    if (!this.normalizeText(assessment?.subtopic)) missingFields.push('subtopic');

    const generatedQuestions = Array.isArray(assessment?.generated_questions)
      ? assessment.generated_questions
      : [];
    const questionCount = Number(assessment?.question_count || 0);
    const effectiveQuestionCount = Math.max(questionCount, generatedQuestions.length);

    if (effectiveQuestionCount < 1) {
      missingFields.push('at least one question');
    }

    const invalidQuestion = generatedQuestions.find(
      (q: any) =>
        !this.normalizeText(q?.question) ||
        !Array.isArray(q?.options) ||
        q.options.filter((opt: any) => this.normalizeText(opt).length > 0).length < 2,
    );

    if (invalidQuestion) {
      throw new BadRequestException(
        'Cannot publish assessment with incomplete question content. Review all questions first.',
      );
    }

    if (missingFields.length > 0) {
      throw new BadRequestException(
        `Cannot publish assessment. Missing required data: ${missingFields.join(', ')}`,
      );
    }
  }

  private assertValidStatusTransition(
    currentStatus: FacultyAssessmentStatus,
    nextStatus: FacultyAssessmentStatus,
  ) {
    if (currentStatus === nextStatus) return;

    const allowedNextByCurrent: Record<FacultyAssessmentStatus, FacultyAssessmentStatus[]> = {
      draft: ['published', 'archived'],
      published: ['draft', 'archived'],
      archived: ['draft'],
    };

    const allowed = allowedNextByCurrent[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${nextStatus}`,
      );
    }
  }

  private async replaceManualQuestions(
    client: any,
    assessmentId: string,
    questions: NormalizedManualQuestion[],
  ) {
    await client.query(
      `DELETE FROM faculty_assessment_questions WHERE assessment_id = $1`,
      [assessmentId],
    );

    for (let i = 0; i < questions.length; i += 1) {
      const question = questions[i];
      const insertedQuestion = await client.query(
        `
        INSERT INTO faculty_assessment_questions (
          assessment_id,
          question_text,
          explanation,
          sort_order
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id
        `,
        [assessmentId, question.question, question.explanation || '', i],
      );

      const questionId = insertedQuestion.rows[0]?.id;
      for (let j = 0; j < question.options.length; j += 1) {
        await client.query(
          `
          INSERT INTO faculty_assessment_options (
            question_id,
            option_text,
            is_correct,
            sort_order
          )
          VALUES ($1, $2, $3, $4)
          `,
          [questionId, question.options[j], j === question.correctIndex, j],
        );
      }
    }
  }

  private async hydrateAssessmentsWithManualQuestions(rows: any[]) {
    if (!Array.isArray(rows) || rows.length === 0) return rows;

    const assessmentIds = rows
      .map((row) => String(row.id || '').trim())
      .filter((id) => id.length > 0);

    if (assessmentIds.length === 0) return rows;

    let qRes: { rows: any[] };
    try {
      qRes = await this.pool.query(
        `
        SELECT
          q.assessment_id::text AS assessment_id,
          q.id::text AS question_id,
          q.question_text,
          q.explanation,
          q.sort_order AS question_sort,
          o.option_text,
          o.is_correct,
          o.sort_order AS option_sort
        FROM faculty_assessment_questions q
        LEFT JOIN faculty_assessment_options o ON o.question_id = q.id
        WHERE q.assessment_id::text = ANY($1::text[])
        ORDER BY q.assessment_id, q.sort_order, o.sort_order
        `,
        [assessmentIds],
      );
    } catch (error: any) {
      this.logger.warn(
        `Manual question hydration skipped due to schema mismatch: ${error?.message || 'unknown error'}`,
      );
      return rows;
    }

    const byAssessment = new Map<string, Array<{
      question_id: string;
      question_text: string;
      explanation: string;
      question_sort: number;
      option_text: string | null;
      is_correct: boolean | null;
      option_sort: number | null;
    }>>();

    qRes.rows.forEach((row) => {
      const key = String(row.assessment_id);
      if (!byAssessment.has(key)) byAssessment.set(key, []);
      byAssessment.get(key)!.push(row as any);
    });

    return rows.map((row) => {
      const key = String(row.id || '');
      const rawRows = byAssessment.get(key) || [];

      if (rawRows.length === 0) {
        return row;
      }

      const questionMap = new Map<string, {
        question: string;
        explanation: string;
        options: Array<{ text: string; sort: number }>;
        correctIndex: number;
        sort: number;
      }>();

      rawRows.forEach((qRow) => {
        const qId = String(qRow.question_id);
        if (!questionMap.has(qId)) {
          questionMap.set(qId, {
            question: String(qRow.question_text || ''),
            explanation: String(qRow.explanation || ''),
            options: [],
            correctIndex: 0,
            sort: Number(qRow.question_sort || 0),
          });
        }

        const entry = questionMap.get(qId)!;
        if (qRow.option_text != null) {
          const optionIndex = entry.options.length;
          entry.options.push({
            text: String(qRow.option_text),
            sort: Number(qRow.option_sort || optionIndex),
          });
          if (qRow.is_correct === true) {
            entry.correctIndex = optionIndex;
          }
        }
      });

      const questions = Array.from(questionMap.values())
        .sort((a, b) => a.sort - b.sort)
        .map((q) => ({
          question: q.question,
          options: q.options.sort((a, b) => a.sort - b.sort).map((o) => o.text),
          correctIndex: q.correctIndex,
          explanation: q.explanation || 'No explanation provided.',
          difficulty: row.difficulty || 'Medium',
          type: 'MCQ',
        }));

      return {
        ...row,
        generated_questions: questions,
        question_count: questions.length,
      };
    });
  }

  async createFacultyAssessment(dto: CreateFacultyAssessmentDto, user: AuthUser) {
    await this.ensureFacultyAssessmentTables();

    const role = this.normalizeRole(user.role);
    if (!this.isFacultyLike(role)) {
      throw new ForbiddenException('Only faculty users can create assessments');
    }

    const subject = dto.subject.trim();
    const moduleName = dto.module.trim();
    const topic = dto.topic.trim();
    const subtopic = dto.subtopic.trim();
    const difficulty = dto.difficulty || 'Medium';
    const questionTypes = this.normalizeQuestionTypes(dto.question_types || ['MCQ']);
    const requestedStatus = this.normalizeStatus(dto.status);
    if (requestedStatus !== 'draft') {
      throw new BadRequestException(
        'Assessments are always created as draft. Use publish action after review.',
      );
    }
    const status: FacultyAssessmentStatus = 'draft';
    const manualQuestions = this.normalizeManualQuestions(dto.questions || []);
    const generatedQuestions = this.toGeneratedQuestionPayload(manualQuestions, difficulty);
    const sourceFileIds = Array.isArray(dto.source_file_ids) ? dto.source_file_ids : [];

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const res = await client.query(
        `
        INSERT INTO faculty_assessments (
          title,
          description,
          subject,
          module,
          topic,
          subtopic,
          difficulty,
          question_count,
          question_types,
          time_limit_minutes,
          instructions,
          source_file_ids,
          source_file_snapshot,
          grounding_summary,
          generated_questions,
          status,
          created_by,
          created_by_role,
          published_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13::jsonb, $14::jsonb, $15::jsonb,
          $16::varchar, $17, $18,
          CASE WHEN $19::text = 'published' THEN NOW() ELSE NULL END
        )
        RETURNING *
        `,
        [
          dto.title.trim(),
          dto.description?.trim() || '',
          subject,
          moduleName,
          topic,
          subtopic,
          difficulty,
          manualQuestions.length,
          questionTypes,
          dto.time_limit_minutes,
          dto.instructions?.trim() || '',
          sourceFileIds,
          JSON.stringify([]),
          JSON.stringify({ mode: 'manual_faculty_creation' }),
          JSON.stringify(generatedQuestions),
          status,
          user.email,
          role,
          status,
        ],
      );

      const created = res.rows[0];
      await this.replaceManualQuestions(client, created.id, manualQuestions);

      await client.query('COMMIT');
      return {
        ...created,
        generated_questions: generatedQuestions,
        question_count: generatedQuestions.length,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listFacultyAssessments(user: AuthUser, filters: FacultyAssessmentFilters = {}) {
    await this.ensureFacultyAssessmentTables();

    const role = this.normalizeRole(user.role);
    if (!this.isFacultyLike(role)) {
      throw new ForbiddenException('Only faculty users can access faculty assessments');
    }

    const whereParts: string[] = [];
    const params: any[] = [];

    const mineOnly = filters.mineOnly !== false || role !== 'admin';
    if (mineOnly) {
      params.push(user.email);
      whereParts.push(`LOWER(created_by) = LOWER($${params.length})`);
    }

    if (filters.subject) {
      params.push(filters.subject);
      whereParts.push(`subject = $${params.length}`);
    }

    if (filters.status) {
      params.push(this.normalizeStatus(filters.status));
      whereParts.push(`status = $${params.length}`);
    }

    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

    const res = await this.pool.query(
      `
      SELECT *
      FROM faculty_assessments
      ${whereClause}
      ORDER BY created_at DESC
      `,
      params,
    );

    return this.hydrateAssessmentsWithManualQuestions(res.rows);
  }

  async listPublishedFacultyAssessments(filters: PublishedFacultyAssessmentFilters = {}) {
    await this.ensureFacultyAssessmentTables();

    const params: any[] = ['published'];
    let whereClause = `WHERE status = $1`;

    if (filters.subject) {
      params.push(filters.subject);
      whereClause += ` AND subject = $${params.length}`;
    }

    if (filters.difficulty) {
      params.push(this.normalizeDifficultyLabel(filters.difficulty));
      whereClause += ` AND difficulty = $${params.length}`;
    }

    if (filters.module) {
      params.push(`%${this.normalizeText(filters.module)}%`);
      whereClause += ` AND module ILIKE $${params.length}`;
    }

    if (filters.topic) {
      params.push(`%${this.normalizeText(filters.topic)}%`);
      whereClause += ` AND topic ILIKE $${params.length}`;
    }

    if (filters.subtopic) {
      params.push(`%${this.normalizeText(filters.subtopic)}%`);
      whereClause += ` AND subtopic ILIKE $${params.length}`;
    }

    if (filters.q) {
      const needle = `%${this.normalizeText(filters.q)}%`;
      params.push(needle);
      whereClause += `
        AND (
          title ILIKE $${params.length}
          OR description ILIKE $${params.length}
          OR module ILIKE $${params.length}
          OR topic ILIKE $${params.length}
          OR subtopic ILIKE $${params.length}
          OR subject ILIKE $${params.length}
        )
      `;
    }

    const sortBy = String(filters.sortBy || 'latest').toLowerCase();
    const orderByClause =
      sortBy === 'difficulty'
        ? `ORDER BY CASE difficulty WHEN 'Hard' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END ASC, published_at DESC NULLS LAST, created_at DESC`
        : sortBy === 'question_count'
          ? `ORDER BY question_count DESC, published_at DESC NULLS LAST, created_at DESC`
          : `ORDER BY published_at DESC NULLS LAST, created_at DESC`;

    const res = await this.pool.query(
      `
      SELECT *
      FROM faculty_assessments
      ${whereClause}
      ${orderByClause}
      LIMIT 100
      `,
      params,
    );

    return this.hydrateAssessmentsWithManualQuestions(res.rows);
  }

  async getFacultyAssessmentById(id: string, user: AuthUser) {
    await this.ensureFacultyAssessmentTables();

    const role = this.normalizeRole(user.role);
    if (!this.isFacultyLike(role)) {
      throw new ForbiddenException('Only faculty users can access faculty assessments');
    }

    const res = await this.pool.query(`SELECT * FROM faculty_assessments WHERE id = $1`, [id]);
    if (res.rowCount === 0) {
      throw new NotFoundException('Faculty assessment not found');
    }

    const row = res.rows[0];
    if (!this.canManageAssessment(row, user)) {
      throw new ForbiddenException('You can only access assessments created by you');
    }

    const [hydrated] = await this.hydrateAssessmentsWithManualQuestions([row]);
    return hydrated;
  }

  async updateFacultyAssessment(id: string, dto: UpdateFacultyAssessmentDto, user: AuthUser) {
    const existing = await this.getFacultyAssessmentById(id, user);

    if (existing.status !== 'draft') {
      throw new BadRequestException(
        'Only draft assessments can be updated. Move the assessment to draft before editing.',
      );
    }

    const subject = dto.subject?.trim() || existing.subject;
    const moduleName = dto.module?.trim() || existing.module;
    const topic = dto.topic?.trim() || existing.topic;
    const subtopic = dto.subtopic?.trim() || existing.subtopic;
    const difficulty = dto.difficulty || existing.difficulty || 'Medium';
    const questionTypes = this.normalizeQuestionTypes(dto.question_types ?? existing.question_types ?? ['MCQ']);
    const timeLimitMinutes = dto.time_limit_minutes ?? existing.time_limit_minutes;
    const sourceFileIds =
      dto.source_file_ids && dto.source_file_ids.length > 0
        ? dto.source_file_ids
        : Array.isArray(existing.source_file_ids)
          ? existing.source_file_ids
          : [];

    const manualQuestions = dto.questions
      ? this.normalizeManualQuestions(dto.questions)
      : (Array.isArray(existing.generated_questions) ? existing.generated_questions : []).map((q: any) => ({
          question: String(q?.question || ''),
          options: Array.isArray(q?.options) ? q.options.map((o: any) => String(o || '')) : [],
          correctIndex: Number.isInteger(q?.correctIndex) ? Number(q.correctIndex) : 0,
          explanation: String(q?.explanation || ''),
        }));

    if (manualQuestions.length === 0) {
      throw new BadRequestException('At least one question is required');
    }

    const generatedQuestions = this.toGeneratedQuestionPayload(manualQuestions, difficulty);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const updated = await client.query(
        `
        UPDATE faculty_assessments
        SET
          title = $2,
          description = $3,
          subject = $4,
          module = $5,
          topic = $6,
          subtopic = $7,
          difficulty = $8,
          question_count = $9,
          question_types = $10,
          time_limit_minutes = $11,
          instructions = $12,
          source_file_ids = $13,
          source_file_snapshot = $14::jsonb,
          grounding_summary = $15::jsonb,
          generated_questions = $16::jsonb,
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
        `,
        [
          id,
          dto.title?.trim() || existing.title,
          dto.description?.trim() ?? existing.description,
          subject,
          moduleName,
          topic,
          subtopic,
          difficulty,
          generatedQuestions.length,
          questionTypes,
          timeLimitMinutes,
          dto.instructions?.trim() ?? existing.instructions,
          sourceFileIds,
          JSON.stringify(existing.source_file_snapshot || []),
          JSON.stringify({ mode: 'manual_faculty_creation' }),
          JSON.stringify(generatedQuestions),
        ],
      );

      if (dto.questions) {
        await this.replaceManualQuestions(client, id, manualQuestions);
      }

      await client.query('COMMIT');
      return {
        ...updated.rows[0],
        generated_questions: generatedQuestions,
        question_count: generatedQuestions.length,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateFacultyAssessmentStatus(
    id: string,
    status: FacultyAssessmentStatus,
    user: AuthUser,
  ) {
    const existing = await this.getFacultyAssessmentById(id, user);
    const currentStatus = this.normalizeStatus(existing.status);
    const nextStatus = this.normalizeStatus(status);

    if (currentStatus === nextStatus) {
      return existing;
    }

    this.assertValidStatusTransition(currentStatus, nextStatus);

    if (nextStatus === 'published') {
      this.ensureAssessmentCanBePublished(existing);
    }

    const result = await this.pool.query(
      `
      UPDATE faculty_assessments
      SET
        status = $2,
        published_at = CASE
          WHEN $2 = 'published' THEN NOW()
          WHEN $2 = 'draft' THEN NULL
          ELSE published_at
        END,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [id, nextStatus],
    );

    return result.rows[0];
  }

  async deleteFacultyAssessment(id: string, user: AuthUser) {
    await this.getFacultyAssessmentById(id, user);
    await this.pool.query(`DELETE FROM faculty_assessments WHERE id = $1`, [id]);
    return { deleted: true, id };
  }

  /**
   * 1. Load Processed Subjects (Workspaces)
   * valid workspaces that have at least one processed file.
   */
    async getSubjects() {
      const res = await this.pool.query(`
        SELECT workspace, COUNT(*) as file_count
        FROM knowledge_base
        WHERE ${this.indexedKbWhereClause('knowledge_base')}
          AND COALESCE(NULLIF(TRIM(workspace), ''), '') <> ''
        GROUP BY workspace
        ORDER BY file_count DESC, workspace ASC
        LIMIT 100
      `);
      return res.rows;
    }

  /**
   * 2. Load Chapters by Subject
   * Aggregates chapters from all KB files in that workspace.
   */
  async getChapters(subject: string) {
    const safeSubject = this.normalizeText(subject);
    if (!safeSubject) return [];

    if (!this._chapterCache) this._chapterCache = new Map();
    if (this._chapterCache.has(safeSubject)) return this._chapterCache.get(safeSubject);

    const res = await this.pool.query(
      `
      SELECT chapters, chapters_structure, syllabus_modules
      FROM knowledge_base
      WHERE workspace = $1
        AND ${this.indexedKbWhereClause('knowledge_base')}
      ORDER BY created_at DESC
      LIMIT 100
      `,
      [safeSubject],
    );

    const distinctChapters = new Set<string>();
    res.rows.forEach((row) => {
      this.extractChapterNames(row)
        .filter((chapter) => chapter.length > 2)
        .forEach((chapter) => distinctChapters.add(chapter));
    });

    const result = Array.from(distinctChapters).sort((a, b) => a.localeCompare(b));
    this._chapterCache.set(safeSubject, result);
    return result;
  }

  /**
   * 3. Load Subtopics by Chapter
   * Since we don't have a strict subtopic hierarchy in phase 2 yet,
   * we can either return empty or try to find chunks that mention the chapter
   * and extract keywords.
   * For now, we'll return a placeholder or simple extraction if possible.
   * Ideally, this should come from a 'topics' column if we added one.
   * If not, we return empty list to unblock frontend.
   */
  async getTopics(subject: string, chapter: string) {
    const safeSubject = this.normalizeText(subject);
    const safeChapter = this.normalizeText(chapter);
    if (!safeSubject || !safeChapter) return [];

    const topicSet = new Set<string>();

    const kbRows = await this.pool.query(
      `
      SELECT chapters_structure, syllabus_modules
      FROM knowledge_base
      WHERE workspace = $1
        AND ${this.indexedKbWhereClause('knowledge_base')}
      ORDER BY created_at DESC
      LIMIT 100
      `,
      [safeSubject],
    );

    kbRows.rows.forEach((row) => {
      this.extractTopicsForChapter(row, safeChapter)
        .filter((topic) => topic.length > 1)
        .forEach((topic) => topicSet.add(topic));
    });

    // Fallback to chunk metadata keywords when structured extraction is sparse.
    if (topicSet.size === 0) {
      try {
        const keywordRows = await this.pool.query(
          `
          SELECT DISTINCT jsonb_array_elements_text(COALESCE(c.metadata->'keywords', '[]'::jsonb)) AS keyword
          FROM knowledge_base_chunks c
          JOIN knowledge_base kb ON kb.id = c.kb_id
          WHERE kb.workspace = $1
            AND ${this.indexedKbWhereClause('kb')}
            AND (
              c.metadata::text ILIKE $2
              OR c.content ILIKE $2
            )
          LIMIT 50
          `,
          [safeSubject, `%${safeChapter}%`],
        );

        keywordRows.rows.forEach((row) => {
          const keyword = this.normalizeTopicLabel(row?.keyword);
          if (keyword.length > 2) topicSet.add(keyword);
        });
      } catch (error: any) {
        this.logger.warn(`getTopics keyword fallback failed: ${error?.message || error}`);
      }
    }

    return Array.from(topicSet).sort((a, b) => a.localeCompare(b));
  }

  /**
   * 4. Load Files/Source Options
   * List files available for the subject
   */
  async getSourceFiles(subject: string) {
    const safeSubject = this.normalizeText(subject);
    if (!safeSubject) return [];

    // Use indexed columns, limit fields, batch fetch
    const res = await this.pool.query(
      `SELECT id, title, file_type, file_name, parse_status, created_at 
       FROM knowledge_base 
       WHERE workspace = $1
         AND ${this.indexedKbWhereClause('knowledge_base')}
       ORDER BY created_at DESC
       LIMIT 100`,
      [safeSubject],
    );
    return res.rows;
  }

  private extractAllTopics(row: any): string[] {
    const topics = new Set<string>();
    const structures = [row?.chapters_structure, row?.syllabus_modules]
      .map((value) => this.parseMaybeJson<any>(value) || value)
      .filter(Boolean);

    for (const structure of structures) {
      const chapterArray = Array.isArray(structure?.chapters)
        ? structure.chapters
        : Array.isArray(structure?.modules)
          ? structure.modules
          : Array.isArray(structure)
            ? structure
            : [];

      for (const chapterNode of chapterArray) {
        const chapterTopics = Array.isArray(chapterNode?.topics) ? chapterNode.topics : [];
        const chapterSubtopics = Array.isArray(chapterNode?.subtopics) ? chapterNode.subtopics : [];

        chapterTopics.forEach((topic: any) => {
          const label = this.normalizeTopicLabel(topic?.name || topic?.title || topic);
          if (label.length > 0) topics.add(label);
        });

        chapterSubtopics.forEach((subtopic: any) => {
          const label = this.normalizeTopicLabel(subtopic?.name || subtopic?.title || subtopic);
          if (label.length > 0) topics.add(label);
        });
      }
    }

    return Array.from(topics);
  }

  private topicMatches(candidate: string, selectedTopic: string): boolean {
    const normalizedCandidate = this.norm(candidate);
    const normalizedSelected = this.norm(selectedTopic);
    if (!normalizedCandidate || !normalizedSelected) return false;
    return (
      normalizedCandidate === normalizedSelected
      || normalizedCandidate.includes(normalizedSelected)
      || normalizedSelected.includes(normalizedCandidate)
    );
  }

  private async validateSelectionAgainstSourceFiles(options: AssessmentOptions): Promise<void> {
    if (!options.sourceFileIds || options.sourceFileIds.length === 0) return;

    const chapter = this.normalizeText(options.chapter);
    const topic = this.normalizeText(options.topic);
    if (!chapter && !topic) return;

    const fileIds = Array.from(new Set(options.sourceFileIds.map((id) => this.normalizeText(id)).filter(Boolean)));
    if (fileIds.length === 0) return;

    const res = await this.pool.query(
      `
      SELECT id, title, chapters, chapters_structure, syllabus_modules, parsed_content
      FROM knowledge_base
      WHERE workspace = $1
        AND id::text = ANY($2::text[])
        AND ${this.indexedKbWhereClause('knowledge_base')}
      LIMIT 100
      `,
      [options.subject || 'mathematics', fileIds],
    );

    if (res.rows.length === 0) {
      throw new BadRequestException('Selected files were not found in indexed knowledge-base content.');
    }

    if (chapter) {
      const chapterFound = res.rows.some((row) =>
        this.extractChapterNames(row).some((candidate) => this.chapterMatches(candidate, chapter)),
      );

      if (!chapterFound) {
        throw new BadRequestException(
          `Selected chapter "${chapter}" is not available in the selected source files.`,
        );
      }
    }

    if (topic) {
      const topicFound = res.rows.some((row) => {
        const structuredTopics = chapter
          ? this.extractTopicsForChapter(row, chapter)
          : this.extractAllTopics(row);

        if (structuredTopics.some((candidate) => this.topicMatches(candidate, topic))) {
          return true;
        }

        const fallbackText = String(row?.parsed_content || row?.chapters || '').toLowerCase();
        return fallbackText.includes(topic.toLowerCase());
      });

      if (!topicFound) {
        throw new BadRequestException(
          `Selected subtopic/topic "${topic}" is not available in the selected source files.`,
        );
      }
    }
  }

  /**
   * 5. Generate Assessment from Processed Chunks
   */
  async generateAssessment(options: AssessmentOptions, user?: Partial<AuthUser>) {
    const safeSubject = this.normalizeText(options.subject);
    if (!safeSubject) {
      throw new BadRequestException('subject is required');
    }

    const safeOptions: AssessmentOptions = {
      ...options,
      subject: safeSubject,
      chapter: this.normalizeText(options.chapter) || undefined,
      topic: this.normalizeText(options.topic) || undefined,
      difficulty: this.normalizeText(options.difficulty) || 'Medium',
      questionCount: Math.max(3, Math.min(Number(options.questionCount || 5), 20)),
      questionTypes: Array.isArray(options.questionTypes) && options.questionTypes.length > 0
        ? options.questionTypes
        : ['MCQ'],
      sourceFileIds: Array.isArray(options.sourceFileIds)
        ? Array.from(new Set(options.sourceFileIds.map((id) => this.normalizeText(id)).filter(Boolean)))
        : undefined,
    };

      await this.validateSelectionAgainstSourceFiles(safeOptions);

    const attemptId = await this.createAssessmentAttempt(safeOptions, user?.email);

    this.logger.log(
      `Generating assessment for ${safeOptions.subject} chapter=${safeOptions.chapter || 'All Chapters'} subtopic=${safeOptions.topic || 'All Subtopics'} count=${safeOptions.questionCount} attempt=${attemptId || 'none'}`,
    );

    // Gather context with optimized query and limit
    const context = await this.retrieveContext(safeOptions);
    if (!context || context.length < 50) {
      this.logger.warn('Insufficient KB context for grounded assessment generation');
      await this.markAssessmentAttemptFailed(
        attemptId,
        'Insufficient KB context for selected subject/chapter/subtopic filters',
      );
      return {
        success: false,
        source: 'knowledge_base',
        attempt_id: attemptId,
        questions: [],
        error: 'Insufficient knowledge-base content for the selected filters. Select more files/topics or broaden chapter constraints.',
      };
    }

    // Compact prompt, remove duplication
    const prompt = `Create a ${safeOptions.difficulty} quiz with ${safeOptions.questionCount} questions based ONLY on the following content. Return JSON array with question, options, correctIndex, explanation.\n\n${context.slice(0, 5000)}`;
    try {
      const responseText = await this.aiService.chat({
        messages: [
          { role: 'system', content: 'You are an expert exam setter. Output ONLY raw JSON.' },
          { role: 'user', content: prompt }
        ]
      });
      const questions = this.parseAiResponse(responseText);
      if (!Array.isArray(questions) || questions.length === 0) {
        this.logger.warn('AI returned no parseable KB-grounded questions');
        await this.markAssessmentAttemptFailed(
          attemptId,
          'No parseable KB-grounded questions were generated',
        );
        return {
          success: false,
          source: 'knowledge_base',
          attempt_id: attemptId,
          questions: [],
          error: 'Quiz generation returned no valid KB-grounded questions. Please retry with a broader chapter/topic selection.',
        };
      }

      await this.markAssessmentAttemptGenerated(attemptId, questions.length);
      this.logger.log(
        `Assessment generation succeeded attempt=${attemptId || 'none'} generated=${questions.length}`,
      );
      return {
        success: true,
        source: 'knowledge_base',
        attempt_id: attemptId,
        questions
      };
    } catch (error) {
      this.logger.error('AI Generation failed', error);
      await this.markAssessmentAttemptFailed(
        attemptId,
        'KB-grounded generation failed due to AI service error',
      );
      return {
        success: false,
        source: 'knowledge_base',
        attempt_id: attemptId,
        questions: [],
        error: 'Failed to generate KB-grounded quiz at this time. Please try again.',
      };
    }
  }

  async completeAssessmentAttempt(
    attemptId: string,
    payload: AssessmentAttemptCompletion,
    user: Partial<AuthUser>,
  ) {
    const safeAttemptId = this.normalizeText(attemptId);
    if (!safeAttemptId) {
      throw new BadRequestException('attempt id is required');
    }

    const requesterEmail = this.normalizeText(user?.email);
    if (!requesterEmail) {
      throw new ForbiddenException('User email is required to complete assessment attempt');
    }

    await this.ensureAssessmentAttemptTable();
    const existing = await this.pool.query(
      `SELECT id, student_email FROM assessment_attempts WHERE id = $1 LIMIT 1`,
      [safeAttemptId],
    );

    if (existing.rows.length === 0) {
      throw new NotFoundException('Assessment attempt not found');
    }

    const ownerEmail = this.normalizeText(existing.rows[0].student_email);
    const role = this.normalizeRole(user?.role);
    const isOwner = this.norm(ownerEmail) === this.norm(requesterEmail);

    if (!isOwner && role !== 'admin') {
      throw new ForbiddenException('You can only complete your own assessment attempts');
    }

    const safeTotal = Math.max(1, Math.min(Number(payload?.total_questions || 0), 200));
    const safeScore = Math.max(0, Math.min(Number(payload?.score || 0), safeTotal));
    const safePercentage = Number.isFinite(Number(payload?.percentage))
      ? Math.max(0, Math.min(Number(payload.percentage), 100))
      : Number(((safeScore / safeTotal) * 100).toFixed(2));
    const safeRecommendation = this.normalizeText(payload?.recommendation_level) || null;
    const safeQuizResultIdRaw = this.normalizeText(payload?.quiz_result_id) || null;
    const safeQuizResultId = safeQuizResultIdRaw
      ? (this.isUuid(safeQuizResultIdRaw) ? safeQuizResultIdRaw : null)
      : null;

    if (safeQuizResultIdRaw && !safeQuizResultId) {
      throw new BadRequestException('quiz_result_id must be a valid UUID');
    }

    const updated = await this.pool.query(
      `
      UPDATE assessment_attempts
      SET status = 'completed',
          score = $2,
          total_questions = $3,
          percentage = $4,
          recommendation_level = $5,
          quiz_result_id = $6,
          completed_at = COALESCE(completed_at, NOW()),
          updated_at = NOW()
      WHERE id = $1
      RETURNING id, student_email, subject, chapter, subtopic, status, score, total_questions, percentage, recommendation_level, quiz_result_id, started_at, completed_at
      `,
      [
        safeAttemptId,
        safeScore,
        safeTotal,
        Number(safePercentage.toFixed(2)),
        safeRecommendation,
        safeQuizResultId,
      ],
    );

    return {
      success: true,
      attempt: updated.rows[0],
    };
  }

  private async retrieveContext(options: AssessmentOptions): Promise<string> {
    // Use indexed columns, limit, and cache
    if (!this._contextCache) this._contextCache = new Map();
    const cacheKey = JSON.stringify(options);
    if (this._contextCache.has(cacheKey)) return this._contextCache.get(cacheKey);

    const params: any[] = [options.subject || 'mathematics'];
    let query = `
      SELECT kbc.content
      FROM knowledge_base_chunks kbc
      JOIN knowledge_base kb ON kbc.kb_id = kb.id
      WHERE kb.workspace = $1
        AND ${this.indexedKbWhereClause('kb')}
    `;

    if (options.sourceFileIds && options.sourceFileIds.length > 0) {
      query += ` AND kb.id::text = ANY($2::text[])`;
      params.push(options.sourceFileIds);
    }

    if (options.chapter) {
      const idx = params.push(`%${options.chapter}%`);
      query += ` AND (kbc.content ILIKE $${idx} OR kbc.metadata::text ILIKE $${idx})`;
    }

    if (options.topic) {
      const idx = params.push(`%${options.topic}%`);
      query += ` AND (kbc.content ILIKE $${idx} OR kbc.metadata::text ILIKE $${idx})`;
    }

    query += ` ORDER BY kbc.chunk_index ASC LIMIT 40`;

    const res = await this.pool.query(query, params);

    const unique = new Set<string>();
    for (const row of res.rows) {
      const content = String(row?.content || '').trim();
      if (!content) continue;
      unique.add(content);
      if (unique.size >= 25) break;
    }

    const result = Array.from(unique).join('\n\n');
    this._contextCache.set(cacheKey, result);
    return result;
  }

  private buildAssessmentPrompt(context: string, options: AssessmentOptions): string {
    return `
      Create a ${options.difficulty} level quiz with ${options.questionCount} questions 
      based EXCLUSIVELY on the following text content.
      
      Subject: ${options.subject}
      Chapter: ${options.chapter || 'General'}
      Question Types: ${options.questionTypes.join(', ')}

      Content:
      ${context.substring(0, 15000)} -- truncated for token limits

      Output Format (JSON Array):
      [
        {
          "question": "Question text...",
          "options": ["A", "B", "C", "D"],
          "correctIndex": 0,
          "explanation": "Why A is correct...",
          "difficulty": "Easy",
          "type": "MCQ"
        }
      ]
      Do not include markdown formatting like \`\`\`json. Just the raw JSON.
    `;
  }

  private parseAiResponse(text: string): any[] {
     try {
         const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
       const parsed = JSON.parse(cleaned);
       if (Array.isArray(parsed)) return parsed;
       if (Array.isArray(parsed?.questions)) return parsed.questions;
       return [];
     } catch (e) {
         this.logger.error('Failed to parse AI JSON', e);
         return [];
     }
  }
}
