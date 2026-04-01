import { Injectable, Logger } from '@nestjs/common';
import { GeminiService } from '../ai/gemini.service';

@Injectable()
export class HandoutExtractionService {
  private readonly logger = new Logger(HandoutExtractionService.name);

  private readonly stopWords = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have', 'in', 'into', 'is', 'it',
    'of', 'on', 'or', 'that', 'the', 'to', 'was', 'were', 'will', 'with', 'this', 'these', 'those', 'their',
    'your', 'our', 'its', 'if', 'then', 'than', 'also', 'can', 'could', 'should', 'would', 'may', 'might',
  ]);

  constructor(private readonly geminiService: GeminiService) {}

  async extractHandoutInformation(
    documentContent: string,
    documentTitle: string,
    workspace: string,
  ): Promise<HandoutExtractionResult> {
    const startedAt = Date.now();

    try {
      const rawText = this.extractRawTextFromPayload(documentContent);
      const cleanedText = this.cleanText(rawText);

      if (!cleanedText || cleanedText.length < 80) {
        this.logger.warn(`Handout extraction received insufficient content for ${documentTitle}`);
        return this.generateFallbackExtraction(documentTitle, cleanedText || rawText || '', workspace, {
          failureReason: 'Insufficient readable content',
          usedAi: false,
        });
      }

      const heuristics = this.extractUsingHeuristics(cleanedText, documentTitle, workspace);
      const aiRefinement = await this.tryAiRefinement(cleanedText, documentTitle, workspace);
      const merged = this.mergeExtraction(heuristics, aiRefinement);
      const result = this.buildFinalResult(merged, cleanedText, documentTitle, workspace, startedAt, aiRefinement.usedAi);

      this.logger.log(
        `Handout extraction complete: title=${result.course_overview.course_title}, chapters=${result.academic_structure.chapters.length}, confidence=${result.extraction_metadata.confidence_score}`,
      );

      return result;
    } catch (error: any) {
      this.logger.error(`Handout extraction failed for ${documentTitle}: ${error?.message || error}`);
      return this.generateFallbackExtraction(documentTitle, documentContent, workspace, {
        failureReason: String(error?.message || 'Unexpected extraction error'),
        usedAi: false,
      });
    }
  }

  getAllTopics(handoutData: HandoutExtractionResult): string[] {
    const topics = new Set<string>();

    (handoutData.academic_structure?.chapters || []).forEach((chapter) => {
      chapter.subtopics.forEach((subtopic) => topics.add(subtopic));
      chapter.topics.forEach((topic) => topics.add(topic));
    });

    (handoutData.modules || []).forEach((module) => {
      (module.topics || []).forEach((topic) => topics.add(topic));
    });

    return Array.from(topics)
      .map((topic) => topic.trim())
      .filter((topic) => topic.length > 0)
      .sort((a, b) => a.localeCompare(b));
  }

  getTopicsByLevel(
    handoutData: HandoutExtractionResult,
    level: 'foundational' | 'intermediate' | 'advanced',
  ): { topics: string[]; description: string } {
    const chapters = handoutData.academic_structure?.chapters || [];
    const total = chapters.length;

    const boundaries = {
      foundational: [0, Math.max(1, Math.ceil(total * 0.34))],
      intermediate: [Math.max(0, Math.floor(total * 0.2)), Math.max(1, Math.ceil(total * 0.75))],
      advanced: [Math.max(0, Math.floor(total * 0.6)), total],
    } as const;

    const descriptions = {
      foundational: 'Fundamental concepts and introductory topics',
      intermediate: 'Core syllabus and applied problem-solving topics',
      advanced: 'Advanced topics, extensions, and synthesis areas',
    } as const;

    const [start, end] = boundaries[level];
    const selected = chapters.slice(start, Math.max(start + 1, end));

    const topics = new Set<string>();
    selected.forEach((chapter) => {
      chapter.subtopics.forEach((value) => topics.add(value));
      chapter.topics.forEach((value) => topics.add(value));
    });

    if (topics.size === 0) {
      (handoutData.modules || []).forEach((module) => {
        (module.topics || []).forEach((value) => topics.add(value));
      });
    }

    return {
      topics: Array.from(topics).sort((a, b) => a.localeCompare(b)),
      description: descriptions[level],
    };
  }

  getWeightageSummary(handoutData: HandoutExtractionResult): string {
    const weightage = handoutData.weightage || [];
    if (weightage.length === 0) return 'No weightage information available';

    return weightage
      .map((item) => `${item.component}: ${item.weightage_percentage}%`)
      .join(' | ');
  }

  getResourcesSummary(
    handoutData: HandoutExtractionResult,
  ): { textbooks: string[]; resources: string[] } {
    const textbooks = (handoutData.textbooks || []).map(
      (book) => `${book.title} by ${book.author}${book.edition ? ` (${book.edition})` : ''}`,
    );
    const resources = (handoutData.reference_books || []).map(
      (book) => `${book.title} - ${book.type}`,
    );

    return { textbooks, resources };
  }

  private extractRawTextFromPayload(payload: string): string {
    const input = String(payload || '').trim();
    if (!input) return '';

    try {
      const maybeJson = JSON.parse(input);
      if (typeof maybeJson === 'string') return maybeJson;
      if (Array.isArray(maybeJson)) {
        return maybeJson.map((entry) => this.safeString(entry)).join('\n');
      }
      if (typeof maybeJson === 'object' && maybeJson) {
        const objectText = [
          maybeJson.parsed_content,
          maybeJson.parsedContent,
          maybeJson.content,
          maybeJson.text,
          maybeJson.transcript,
          maybeJson.body,
        ]
          .map((entry) => this.safeString(entry))
          .filter((entry) => entry.length > 0)
          .join('\n');

        if (objectText) return objectText;
      }
    } catch {
      // Input is plain text.
    }

    return input;
  }

  private cleanText(rawText: string): string {
    return String(rawText || '')
      .replace(/\u0000/g, ' ')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\t\f\v]+/g, ' ')
      .replace(/[ ]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[-_=]{5,}/g, '\n')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim()
      .slice(0, 240000);
  }

  private extractUsingHeuristics(
    cleanedText: string,
    documentTitle: string,
    workspace: string,
  ): ExtractionDraft {
    const lines = cleanedText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const normalizedTitle = this.inferTitle(lines, documentTitle);
    const subject = this.inferSubject(lines, workspace, normalizedTitle);
    const overview = this.inferOverview(cleanedText);
    const keywords = this.inferKeywords(cleanedText, 20);
    const learningObjectives = this.inferLearningObjectives(lines, cleanedText, 12);

    const chapterCandidates = this.inferChaptersAndSubtopics(lines);
    const fallbackChapters = chapterCandidates.length > 0
      ? chapterCandidates
      : this.fallbackChaptersFromLines(lines);

    const chapters = fallbackChapters.slice(0, 24).map((chapter, idx) => {
      const normalizedSubtopics = this.uniqueCleanList(chapter.subtopics, 10);
      const chapterTopics = normalizedSubtopics.length > 0
        ? normalizedSubtopics
        : this.uniqueCleanList(chapter.topics, 8);

      const chapterKeywords = this.uniqueCleanList(
        chapter.keywords.length > 0 ? chapter.keywords : keywords.slice(0, 8),
        12,
      );

      return {
        id: chapter.id || `ch-${idx + 1}`,
        title: chapter.title || `Chapter ${idx + 1}`,
        chapter_number: Number.isFinite(Number(chapter.chapter_number)) ? Number(chapter.chapter_number) : idx + 1,
        topics: chapterTopics,
        subtopics: normalizedSubtopics,
        learning_objectives: this.uniqueCleanList(chapter.learning_objectives, 8),
        keywords: chapterKeywords,
        confidence: this.computeChapterConfidence(chapter.title, chapterTopics, normalizedSubtopics),
      };
    });

    const syllabusOverview = this.buildSyllabusOverview(subject, overview, chapters, keywords);

    return {
      title: normalizedTitle,
      subject,
      syllabus_overview: syllabusOverview,
      chapters,
      learning_objectives: this.uniqueCleanList(learningObjectives, 16),
      important_keywords: this.uniqueCleanList(keywords, 24),
      source_quality: {
        line_count: lines.length,
        has_headings: chapters.length > 0,
        has_objectives: learningObjectives.length > 0,
      },
    };
  }

  private async tryAiRefinement(
    cleanedText: string,
    documentTitle: string,
    workspace: string,
  ): Promise<AiRefinementResult> {
    const prompt = `You are an expert academic syllabus parser.
Extract structured fields from this handout text, being tolerant of noisy formatting.
If uncertain, return partial fields instead of guessing.

Title: ${documentTitle}
Workspace: ${workspace}
Text:\n${cleanedText.slice(0, 18000)}

Return STRICT JSON with this schema:
{
  "title": "string",
  "subject": "string",
  "syllabus_overview": "string",
  "chapters": [
    {
      "title": "string",
      "chapter_number": 1,
      "topics": ["string"],
      "subtopics": ["string"],
      "learning_objectives": ["string"],
      "keywords": ["string"]
    }
  ],
  "learning_objectives": ["string"],
  "important_keywords": ["string"],
  "confidence_hint": 0.0
}`;

    try {
      const raw = await this.geminiService.generateContent(
        prompt,
        this.geminiService.getProModel(),
        undefined,
        undefined,
        'application/json',
      );
      const parsed = this.geminiService.parseJson<Record<string, any>>(raw);

      return {
        usedAi: true,
        draft: {
          title: this.safeString(parsed.title),
          subject: this.safeString(parsed.subject),
          syllabus_overview: this.safeString(parsed.syllabus_overview),
          chapters: this.normalizeAiChapters(parsed.chapters),
          learning_objectives: this.asStringArray(parsed.learning_objectives),
          important_keywords: this.asStringArray(parsed.important_keywords),
          source_quality: {
            line_count: 0,
            has_headings: Array.isArray(parsed.chapters) && parsed.chapters.length > 0,
            has_objectives: this.asStringArray(parsed.learning_objectives).length > 0,
          },
        },
        confidenceHint: this.boundToRange(Number(parsed.confidence_hint), 0, 1),
      };
    } catch (error: any) {
      this.logger.warn(`AI refinement unavailable; using heuristic-only extraction. ${error?.message || error}`);
      return {
        usedAi: false,
        draft: null,
        confidenceHint: null,
      };
    }
  }

  private mergeExtraction(primary: ExtractionDraft, ai: AiRefinementResult): ExtractionDraft {
    if (!ai.draft) return primary;

    const mergedChapters = this.mergeChapters(primary.chapters, ai.draft.chapters);

    return {
      title: ai.draft.title || primary.title,
      subject: ai.draft.subject || primary.subject,
      syllabus_overview: ai.draft.syllabus_overview || primary.syllabus_overview,
      chapters: mergedChapters,
      learning_objectives: this.uniqueCleanList(
        [...primary.learning_objectives, ...ai.draft.learning_objectives],
        20,
      ),
      important_keywords: this.uniqueCleanList(
        [...primary.important_keywords, ...ai.draft.important_keywords],
        30,
      ),
      source_quality: {
        line_count: primary.source_quality.line_count,
        has_headings: primary.source_quality.has_headings || ai.draft.source_quality.has_headings,
        has_objectives: primary.source_quality.has_objectives || ai.draft.source_quality.has_objectives,
      },
    };
  }

  private buildFinalResult(
    draft: ExtractionDraft,
    cleanedText: string,
    documentTitle: string,
    workspace: string,
    startedAt: number,
    usedAi: boolean,
  ): HandoutExtractionResult {
    const modules = draft.chapters.map((chapter) => ({
      module_name: chapter.title,
      module_number: chapter.chapter_number,
      duration: '',
      topics: this.uniqueCleanList([...chapter.topics, ...chapter.subtopics], 12),
      key_concepts: chapter.keywords.slice(0, 10),
      learning_outcomes: chapter.learning_objectives.slice(0, 8),
    }));

    const topKeywords = this.uniqueCleanList(
      draft.important_keywords.length > 0 ? draft.important_keywords : this.inferKeywords(cleanedText, 18),
      24,
    );

    const confidence = this.computeGlobalConfidence(draft, cleanedText, usedAi);
    const partial = this.detectPartialStructure(draft);

    return {
      course_overview: {
        course_name: draft.subject || draft.title,
        course_code: this.extractCourseCode(cleanedText),
        course_title: draft.title || documentTitle || 'Course Handout',
        credits: this.extractCredits(cleanedText),
        level: this.extractLevel(cleanedText),
        prerequisites: this.extractPrerequisites(cleanedText),
        duration: this.extractDuration(cleanedText),
      },
      learning_objectives: this.uniqueCleanList(draft.learning_objectives, 20),
      modules,
      weightage: this.extractWeightage(cleanedText),
      textbooks: this.extractTextbooks(cleanedText),
      reference_books: this.extractReferenceBooks(cleanedText),
      online_resources: this.extractOnlineResources(cleanedText),
      assessment_methods: this.extractAssessmentMethods(cleanedText),
      evaluation_criteria: this.extractEvaluationCriteria(cleanedText),
      course_policies: this.extractCoursePolicies(cleanedText),
      special_topics: this.extractSpecialTopics(cleanedText),
      academic_structure: {
        title: draft.title,
        subject: draft.subject,
        syllabus_overview: draft.syllabus_overview,
        chapters: draft.chapters,
        learning_objectives: this.uniqueCleanList(draft.learning_objectives, 20),
        important_keywords: topKeywords,
      },
      selector_payload: {
        subject: draft.subject,
        chapters: draft.chapters.map((chapter) => ({
          id: chapter.id,
          title: chapter.title,
          subtopics: chapter.subtopics,
          topics: chapter.topics,
          keywords: chapter.keywords,
        })),
      },
      rag_metadata: {
        subject: draft.subject,
        overview: draft.syllabus_overview,
        top_keywords: topKeywords,
        chapter_tags: draft.chapters.map((chapter) => chapter.title),
        objective_tags: this.uniqueCleanList(draft.learning_objectives, 20),
      },
      extraction_metadata: {
        source_document: documentTitle,
        workspace,
        extracted_at: new Date().toISOString(),
        confidence_score: confidence,
        confidence_label: this.confidenceLabel(confidence),
        used_ai: usedAi,
        partial_structure: partial,
        processing_ms: Date.now() - startedAt,
      },
    };
  }

  private detectPartialStructure(draft: ExtractionDraft): boolean {
    if (!draft.title || !draft.subject) return true;
    if (draft.chapters.length === 0) return true;

    const hasAnySubtopics = draft.chapters.some((chapter) => chapter.subtopics.length > 0);
    const hasObjectives = draft.learning_objectives.length > 0;

    return !(hasAnySubtopics && hasObjectives);
  }

  private computeGlobalConfidence(draft: ExtractionDraft, text: string, usedAi: boolean): number {
    let score = 0;

    if (draft.title.length >= 4) score += 12;
    if (draft.subject.length >= 3) score += 10;
    if (draft.syllabus_overview.length >= 80) score += 12;

    const chapterCount = draft.chapters.length;
    if (chapterCount >= 8) score += 24;
    else if (chapterCount >= 4) score += 18;
    else if (chapterCount >= 2) score += 12;
    else if (chapterCount >= 1) score += 6;

    const subtopicCount = draft.chapters.reduce((acc, chapter) => acc + chapter.subtopics.length, 0);
    if (subtopicCount >= 20) score += 12;
    else if (subtopicCount >= 10) score += 8;
    else if (subtopicCount >= 4) score += 5;

    const objectiveCount = draft.learning_objectives.length;
    if (objectiveCount >= 8) score += 10;
    else if (objectiveCount >= 4) score += 7;
    else if (objectiveCount >= 1) score += 4;

    const keywordCount = draft.important_keywords.length;
    if (keywordCount >= 15) score += 10;
    else if (keywordCount >= 8) score += 7;
    else if (keywordCount >= 3) score += 4;

    const textLength = String(text || '').length;
    if (textLength > 7000) score += 6;
    else if (textLength > 2500) score += 4;
    else if (textLength > 1000) score += 2;

    if (usedAi) score += 4;

    return this.boundToRange(Math.round(score), 20, 99);
  }

  private confidenceLabel(score: number): 'low' | 'medium' | 'high' {
    if (score >= 80) return 'high';
    if (score >= 55) return 'medium';
    return 'low';
  }

  private mergeChapters(base: AcademicChapter[], incoming: AcademicChapter[]): AcademicChapter[] {
    if (incoming.length === 0) return base;
    if (base.length === 0) return incoming;

    const byTitle = new Map<string, AcademicChapter>();

    const add = (chapter: AcademicChapter) => {
      const key = this.normalizeKey(chapter.title || chapter.id);
      if (!key) return;

      const existing = byTitle.get(key);
      if (!existing) {
        byTitle.set(key, chapter);
        return;
      }

      byTitle.set(key, {
        ...existing,
        chapter_number: Math.min(existing.chapter_number, chapter.chapter_number),
        topics: this.uniqueCleanList([...existing.topics, ...chapter.topics], 12),
        subtopics: this.uniqueCleanList([...existing.subtopics, ...chapter.subtopics], 12),
        learning_objectives: this.uniqueCleanList([...existing.learning_objectives, ...chapter.learning_objectives], 10),
        keywords: this.uniqueCleanList([...existing.keywords, ...chapter.keywords], 14),
        confidence: this.boundToRange(Math.round((existing.confidence + chapter.confidence) / 2), 25, 98),
      });
    };

    base.forEach(add);
    incoming.forEach(add);

    return Array.from(byTitle.values())
      .sort((a, b) => a.chapter_number - b.chapter_number)
      .map((chapter, idx) => ({ ...chapter, id: chapter.id || `ch-${idx + 1}` }));
  }

  private normalizeAiChapters(input: any): AcademicChapter[] {
    if (!Array.isArray(input)) return [];

    return input
      .map((entry: any, idx: number) => {
        const title = this.safeString(entry?.title) || this.safeString(entry?.chapter) || this.safeString(entry?.name);
        if (!title) return null;

        const topics = this.asStringArray(entry?.topics);
        const subtopics = this.asStringArray(entry?.subtopics);
        const objectives = this.asStringArray(entry?.learning_objectives);
        const keywords = this.asStringArray(entry?.keywords);

        return {
          id: this.makeSlug(title, `ch-${idx + 1}`),
          title,
          chapter_number: Number.isFinite(Number(entry?.chapter_number)) ? Number(entry.chapter_number) : idx + 1,
          topics: this.uniqueCleanList(topics, 12),
          subtopics: this.uniqueCleanList(subtopics, 12),
          learning_objectives: this.uniqueCleanList(objectives, 10),
          keywords: this.uniqueCleanList(keywords, 14),
          confidence: this.computeChapterConfidence(title, topics, subtopics),
        } as AcademicChapter;
      })
      .filter((entry: AcademicChapter | null): entry is AcademicChapter => Boolean(entry));
  }

  private inferTitle(lines: string[], documentTitle: string): string {
    const titleCandidates = lines
      .slice(0, 25)
      .filter((line) => line.length >= 8 && line.length <= 120)
      .filter((line) => !/^unit\s+\d+/i.test(line))
      .filter((line) => !/^chapter\s+\d+/i.test(line));

    const header = titleCandidates.find((line) =>
      /course|subject|syllabus|outline|curriculum|module|handout|lesson\s*plan/i.test(line),
    );

    return header || this.safeString(documentTitle) || titleCandidates[0] || 'Course Handout';
  }

  private inferSubject(lines: string[], workspace: string, fallbackTitle: string): string {
    const subjectLine = lines
      .slice(0, 60)
      .find((line) => /^(subject|course|paper|discipline)\s*[:\-]/i.test(line));

    if (subjectLine) {
      const extracted = subjectLine.replace(/^(subject|course|paper|discipline)\s*[:\-]\s*/i, '').trim();
      if (extracted.length > 2) return extracted;
    }

    const titleSubject = fallbackTitle
      .replace(/\b(syllabus|course|handout|outline|curriculum|module)\b/gi, '')
      .replace(/[()\[\]{}]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (titleSubject.length > 3) return titleSubject;

    return this.safeString(workspace) || 'General';
  }

  private inferOverview(text: string): string {
    const section = this.extractNamedSection(text, [
      'course overview',
      'about the course',
      'course description',
      'introduction',
      'overview',
    ]);

    if (section.length >= 90) return section.slice(0, 900);

    const paragraphs = text
      .split(/\n\n+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 60);

    return (paragraphs[0] || text.slice(0, 450)).trim();
  }

  private inferLearningObjectives(lines: string[], text: string, limit: number): string[] {
    const objectiveSection = this.extractNamedSection(text, [
      'learning objectives',
      'course outcomes',
      'learning outcomes',
      'objectives',
      'outcomes',
    ]);

    const objectiveLines = objectiveSection
      .split('\n')
      .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 20 && line.length <= 200);

    const verbs = /(understand|apply|analyze|design|evaluate|create|demonstrate|implement|solve|model|compare|explain|identify)/i;

    const lineDerived = lines
      .filter((line) => verbs.test(line))
      .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 20 && line.length <= 200);

    const merged = this.uniqueCleanList([...objectiveLines, ...lineDerived], limit);
    if (merged.length > 0) return merged;

    return [
      'Understand and explain core concepts covered in the syllabus.',
      'Apply course methods to solve discipline-relevant problems.',
      'Evaluate and communicate solutions using appropriate reasoning.',
    ];
  }

  private inferChaptersAndSubtopics(lines: string[]): AcademicChapter[] {
    const chapters: AcademicChapter[] = [];
    let current: AcademicChapter | null = null;

    const chapterPattern = /^(chapter|unit|module|part)\s*([0-9ivx]+)?\s*[:\-.]?\s*(.+)$/i;
    const numberedHeadingPattern = /^([0-9]{1,2}(?:\.[0-9]{1,2})?)\s+(.{4,120})$/;
    const bulletPattern = /^[-*\u2022]\s+(.{3,120})$/;

    const pushCurrent = () => {
      if (!current) return;
      current.topics = this.uniqueCleanList(current.topics, 12);
      current.subtopics = this.uniqueCleanList(current.subtopics, 12);
      current.learning_objectives = this.uniqueCleanList(current.learning_objectives, 10);
      current.keywords = this.uniqueCleanList(current.keywords, 12);
      current.confidence = this.computeChapterConfidence(current.title, current.topics, current.subtopics);
      chapters.push(current);
      current = null;
    };

    lines.forEach((line) => {
      const chapterMatch = line.match(chapterPattern);
      if (chapterMatch) {
        pushCurrent();

        const numberRaw = chapterMatch[2] || '';
        const chapterTitle = chapterMatch[3]?.trim() || line.trim();

        current = {
          id: this.makeSlug(chapterTitle, `ch-${chapters.length + 1}`),
          title: chapterTitle,
          chapter_number: this.parseOrdinal(numberRaw) || chapters.length + 1,
          topics: [],
          subtopics: [],
          learning_objectives: [],
          keywords: [],
          confidence: 55,
        };
        return;
      }

      const numberedMatch = line.match(numberedHeadingPattern);
      if (numberedMatch && /\./.test(numberedMatch[1])) {
        if (current) {
          const topic = numberedMatch[2].trim();
          if (topic.length >= 3 && topic.length <= 120) {
            current.subtopics.push(topic);
          }
        }
        return;
      }

      const bulletMatch = line.match(bulletPattern);
      if (bulletMatch) {
        const bulletText = bulletMatch[1].trim();
        if (!current) {
          current = {
            id: `ch-${chapters.length + 1}`,
            title: `Chapter ${chapters.length + 1}`,
            chapter_number: chapters.length + 1,
            topics: [],
            subtopics: [],
            learning_objectives: [],
            keywords: [],
            confidence: 40,
          };
        }

        if (/(objective|outcome)/i.test(bulletText)) {
          current.learning_objectives.push(bulletText);
        } else {
          current.subtopics.push(bulletText);
        }
      }

      if (current && !chapterMatch) {
        if (line.length >= 5 && line.length <= 90 && /^[A-Za-z].*/.test(line) && !/[:;]/.test(line.slice(0, 8))) {
          if (!/attendance|policy|assessment|reference|textbook/i.test(line)) {
            current.topics.push(line);
          }
        }
      }
    });

    pushCurrent();

    return chapters
      .map((chapter, idx) => ({ ...chapter, chapter_number: chapter.chapter_number || idx + 1 }))
      .slice(0, 24);
  }

  private fallbackChaptersFromLines(lines: string[]): AcademicChapter[] {
    const headingLike = lines
      .filter((line) => line.length >= 6 && line.length <= 90)
      .filter((line) => /^[A-Z0-9].*/.test(line))
      .filter((line) => !/^(course|subject|code|credits|evaluation|attendance|textbook|reference)\b/i.test(line))
      .slice(0, 15);

    const chunks = this.chunkArray(headingLike, 3);

    return chunks.map((group, idx) => {
      const title = group[0] || `Chapter ${idx + 1}`;
      const subtopics = group.slice(1);
      const keywords = this.inferKeywords(`${title}\n${subtopics.join('\n')}`, 8);

      return {
        id: this.makeSlug(title, `ch-${idx + 1}`),
        title,
        chapter_number: idx + 1,
        topics: this.uniqueCleanList(group, 8),
        subtopics: this.uniqueCleanList(subtopics, 8),
        learning_objectives: [],
        keywords,
        confidence: this.computeChapterConfidence(title, group, subtopics),
      };
    });
  }

  private buildSyllabusOverview(
    subject: string,
    overview: string,
    chapters: AcademicChapter[],
    keywords: string[],
  ): string {
    const chapterSummary = chapters.length > 0
      ? `The syllabus covers ${chapters.length} chapter(s), including ${chapters.slice(0, 4).map((chapter) => chapter.title).join(', ')}.`
      : 'The syllabus structure appears partially available and requires review.';

    const keywordSummary = keywords.length > 0
      ? `Key themes: ${keywords.slice(0, 8).join(', ')}.`
      : '';

    const baseOverview = overview.length > 0
      ? overview
      : `This handout defines the scope and academic progression for ${subject}.`;

    return `${baseOverview} ${chapterSummary} ${keywordSummary}`.replace(/\s+/g, ' ').trim();
  }

  private inferKeywords(text: string, limit: number): string[] {
    const normalized = String(text || '').toLowerCase();
    const tokens = normalized
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 4)
      .filter((token) => !this.stopWords.has(token));

    const frequency = new Map<string, number>();
    tokens.forEach((token) => {
      const current = frequency.get(token) || 0;
      frequency.set(token, current + 1);
    });

    return Array.from(frequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([token]) => token);
  }

  private extractNamedSection(text: string, names: string[]): string {
    const lines = text.split('\n');
    const nameRegex = new RegExp(`^\\s*(?:${names.map((name) => this.escapeRegex(name)).join('|')})\\s*[:\\-]?\\s*$`, 'i');

    for (let i = 0; i < lines.length; i += 1) {
      if (!nameRegex.test(lines[i])) continue;

      const sectionLines: string[] = [];
      for (let j = i + 1; j < Math.min(lines.length, i + 80); j += 1) {
        const candidate = lines[j].trim();
        if (!candidate) {
          if (sectionLines.length > 0) break;
          continue;
        }
        if (/^[A-Z][A-Za-z ]{3,40}:?$/.test(candidate) && sectionLines.length > 4) break;
        sectionLines.push(candidate);
      }

      const section = sectionLines.join('\n').trim();
      if (section.length > 0) return section;
    }

    return '';
  }

  private extractCourseCode(text: string): string | null {
    const match = text.match(/\b([A-Z]{2,6}\s*[-:]?\s*\d{2,4}[A-Z]?)\b/);
    return match ? match[1].replace(/\s+/g, '') : null;
  }

  private extractCredits(text: string): string | null {
    const creditMatch = text.match(/\b(\d{1,2})\s*(credits?|cr)\b/i);
    if (creditMatch) return `${creditMatch[1]} Credits`;

    const ltpMatch = text.match(/\bL\s*:\s*\d+\s*T\s*:\s*\d+\s*P\s*:\s*\d+\b/i);
    return ltpMatch ? ltpMatch[0] : null;
  }

  private extractLevel(text: string): string {
    if (/postgraduate|pg\b|master'?s|m\.tech|m\.sc/i.test(text)) return 'Postgraduate';
    if (/undergraduate|ug\b|b\.tech|b\.e\b|b\.sc/i.test(text)) return 'Undergraduate';
    return 'Mixed';
  }

  private extractPrerequisites(text: string): string[] {
    const section = this.extractNamedSection(text, ['prerequisite', 'prerequisites']);
    if (!section) return [];

    return this.uniqueCleanList(
      section
        .split(/\n|;|,/)
        .map((part) => part.replace(/^[-*\d.)\s]+/, '').trim())
        .filter((part) => part.length >= 3),
      12,
    );
  }

  private extractDuration(text: string): string {
    const match = text.match(/\b(\d{1,2})\s*(weeks?|months?|hours?)\b/i);
    if (match) return `${match[1]} ${match[2]}`;
    if (/semester/i.test(text)) return 'Full Semester';
    return 'As per academic calendar';
  }

  private extractWeightage(text: string): HandoutExtractionResult['weightage'] {
    const results: HandoutExtractionResult['weightage'] = [];
    const lines = text.split('\n');

    lines.forEach((line) => {
      const normalized = line.trim();
      if (!normalized) return;

      const percentMatch = normalized.match(/(.+?)\s*(\d{1,3})\s*%/);
      if (!percentMatch) return;

      const component = percentMatch[1].replace(/[:\-]+$/, '').trim();
      const percent = Number(percentMatch[2]);
      if (!component || !Number.isFinite(percent) || percent <= 0 || percent > 100) return;

      results.push({
        component,
        weightage_percentage: percent,
        total_marks: percent,
        description: normalized,
      });
    });

    if (results.length > 0) {
      return this.dedupeBy(results, (entry) => this.normalizeKey(entry.component)).slice(0, 10);
    }

    return [
      {
        component: 'Internal Assessment',
        weightage_percentage: 40,
        total_marks: 40,
        description: 'Assignments, quizzes, and periodic evaluations',
      },
      {
        component: 'End-Term Assessment',
        weightage_percentage: 60,
        total_marks: 60,
        description: 'Final examination or comprehensive evaluation',
      },
    ];
  }

  private extractTextbooks(text: string): HandoutExtractionResult['textbooks'] {
    const section = this.extractNamedSection(text, ['textbooks', 'recommended textbooks', 'books']);
    const lines = section
      .split('\n')
      .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 6)
      .slice(0, 8);

    const books = lines.map((line) => this.parseBookLine(line));

    if (books.length > 0) return books;

    return [
      {
        title: 'Course Material',
        author: 'Faculty Team',
        edition: null,
        isbn: null,
        publication_year: null,
        relevant_chapters: [],
      },
    ];
  }

  private extractReferenceBooks(text: string): HandoutExtractionResult['reference_books'] {
    const section = this.extractNamedSection(text, ['reference books', 'references', 'additional reading']);
    const lines = section
      .split('\n')
      .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 6)
      .slice(0, 12);

    return lines.map((line) => {
      const parsed = this.parseBookLine(line);
      return {
        title: parsed.title,
        author: parsed.author,
        type: 'reference',
        relevance: 'Supplementary reading for deeper understanding',
      };
    });
  }

  private extractOnlineResources(text: string): HandoutExtractionResult['online_resources'] {
    const urlRegex = /https?:\/\/[^\s)]+/gi;
    const urls = Array.from(new Set((text.match(urlRegex) || []).map((url) => url.trim()))).slice(0, 12);

    return urls.map((url) => ({
      name: this.safeHostName(url),
      url,
      description: 'Online learning resource',
      access_type: /coursera|udemy|ieeexplore|acm\.org|scienceDirect/i.test(url) ? 'subscription' : 'free',
    }));
  }

  private extractAssessmentMethods(text: string): HandoutExtractionResult['assessment_methods'] {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    const patterns = [
      { key: 'quiz', type: 'Quiz', format: 'MCQ/Short' },
      { key: 'assignment', type: 'Assignment', format: 'Written/Practical' },
      { key: 'project', type: 'Project', format: 'Implementation/Report' },
      { key: 'mid', type: 'Mid-Semester Exam', format: 'Written' },
      { key: 'final', type: 'Final Exam', format: 'Written/Comprehensive' },
      { key: 'presentation', type: 'Presentation', format: 'Oral/Slides' },
      { key: 'lab', type: 'Lab Evaluation', format: 'Practical' },
    ];

    const methods = patterns
      .filter((pattern) => lines.some((line) => line.toLowerCase().includes(pattern.key)))
      .map((pattern) => ({
        type: pattern.type,
        format: pattern.format,
        duration: null,
        description: `Detected from course handout mentions of ${pattern.key}.`,
      }));

    return methods.length > 0
      ? methods
      : [{ type: 'Course Assessment', format: 'Mixed', duration: null, description: 'As per faculty guidelines' }];
  }

  private extractEvaluationCriteria(text: string): HandoutExtractionResult['evaluation_criteria'] {
    const section = this.extractNamedSection(text, ['grading policy', 'evaluation criteria', 'grading rubric']);
    if (!section) {
      return [
        {
          criteria: 'Overall course performance',
          excellent: '>= 85%',
          good: '70% - 84%',
          satisfactory: '50% - 69%',
          needs_improvement: '< 50%',
        },
      ];
    }

    return [
      {
        criteria: 'Course-defined rubric',
        excellent: this.extractBand(section, /(excellent|o\s*grade|a\+)/i, 'High distinction'),
        good: this.extractBand(section, /(good|a\s*grade|b\+)/i, 'Strong performance'),
        satisfactory: this.extractBand(section, /(satisfactory|average|pass)/i, 'Meets minimum criteria'),
        needs_improvement: this.extractBand(section, /(improvement|fail|below)/i, 'Below minimum criteria'),
      },
    ];
  }

  private extractCoursePolicies(text: string): HandoutExtractionResult['course_policies'] {
    return {
      attendance: this.extractPolicy(text, ['attendance']),
      late_submission: this.extractPolicy(text, ['late submission', 'late policy']),
      academic_integrity: this.extractPolicy(text, ['academic integrity', 'plagiarism', 'honor code']),
      disabilities: this.extractPolicy(text, ['disability', 'accessibility', 'accommodation']),
      office_hours: this.extractPolicy(text, ['office hours', 'consultation', 'faculty hours']),
    };
  }

  private extractSpecialTopics(text: string): string[] {
    const section = this.extractNamedSection(text, [
      'special topics',
      'emerging topics',
      'advanced topics',
      'case studies',
      'industry applications',
    ]);

    if (!section) return [];

    return this.uniqueCleanList(
      section
        .split(/\n|,|;/)
        .map((part) => part.replace(/^[-*\d.)\s]+/, '').trim())
        .filter((part) => part.length >= 4),
      15,
    );
  }

  private computeChapterConfidence(title: string, topics: string[], subtopics: string[]): number {
    let score = 35;
    if (title.length >= 6) score += 20;
    if (topics.length >= 2) score += 20;
    if (subtopics.length >= 2) score += 25;
    return this.boundToRange(score, 20, 98);
  }

  private parseBookLine(line: string): HandoutExtractionResult['textbooks'][number] {
    const cleaned = line.replace(/\s+/g, ' ').trim();
    const byMatch = cleaned.match(/(.+?)\s+by\s+(.+)/i);

    let title = cleaned;
    let author = 'Unknown';

    if (byMatch) {
      title = byMatch[1].trim();
      author = byMatch[2].trim();
    } else {
      const parts = cleaned.split(',').map((part) => part.trim()).filter(Boolean);
      if (parts.length >= 2) {
        title = parts[0];
        author = parts[1];
      }
    }

    const yearMatch = cleaned.match(/\b(19\d{2}|20\d{2})\b/);
    return {
      title,
      author,
      edition: null,
      isbn: null,
      publication_year: yearMatch ? Number(yearMatch[1]) : null,
      relevant_chapters: [],
    };
  }

  private extractPolicy(text: string, labels: string[]): string | null {
    const section = this.extractNamedSection(text, labels);
    if (section) return section.split('\n').slice(0, 4).join(' ').slice(0, 400).trim();

    const line = text
      .split('\n')
      .map((entry) => entry.trim())
      .find((entry) => labels.some((label) => new RegExp(`\\b${this.escapeRegex(label)}\\b`, 'i').test(entry)));

    return line || null;
  }

  private extractBand(section: string, regex: RegExp, fallback: string): string {
    const line = section
      .split('\n')
      .map((entry) => entry.trim())
      .find((entry) => regex.test(entry));

    return line || fallback;
  }

  private generateFallbackExtraction(
    title: string,
    content: string,
    workspace: string,
    options?: { failureReason?: string; usedAi?: boolean },
  ): HandoutExtractionResult {
    const safeTitle = this.safeString(title) || 'Course Handout';
    const clean = this.cleanText(this.extractRawTextFromPayload(content));
    const keyTerms = this.inferKeywords(clean, 12);

    const chapter: AcademicChapter = {
      id: 'ch-1',
      title: 'Course Overview',
      chapter_number: 1,
      topics: keyTerms.slice(0, 5),
      subtopics: keyTerms.slice(0, 5),
      learning_objectives: [
        'Understand foundational concepts from the provided handout.',
        'Apply the key ideas in guided assessments and tutorials.',
      ],
      keywords: keyTerms,
      confidence: 35,
    };

    return {
      course_overview: {
        course_name: safeTitle,
        course_code: null,
        course_title: safeTitle,
        credits: null,
        level: 'Mixed',
        prerequisites: [],
        duration: 'As per academic calendar',
      },
      learning_objectives: chapter.learning_objectives,
      modules: [
        {
          module_name: chapter.title,
          module_number: 1,
          duration: '',
          topics: chapter.topics,
          key_concepts: chapter.keywords,
          learning_outcomes: chapter.learning_objectives,
        },
      ],
      weightage: [
        {
          component: 'Internal Assessment',
          weightage_percentage: 40,
          total_marks: 40,
          description: 'Default fallback distribution',
        },
        {
          component: 'End-Term Assessment',
          weightage_percentage: 60,
          total_marks: 60,
          description: 'Default fallback distribution',
        },
      ],
      textbooks: [
        {
          title: 'Course Material',
          author: 'Faculty Team',
          edition: null,
          isbn: null,
          publication_year: null,
          relevant_chapters: [],
        },
      ],
      reference_books: [],
      online_resources: [],
      assessment_methods: [
        {
          type: 'Course Assessment',
          format: 'Mixed',
          duration: null,
          description: 'Fallback assessment method due to limited extraction.',
        },
      ],
      evaluation_criteria: [
        {
          criteria: 'Overall course performance',
          excellent: '>= 85%',
          good: '70% - 84%',
          satisfactory: '50% - 69%',
          needs_improvement: '< 50%',
        },
      ],
      course_policies: {
        attendance: null,
        late_submission: null,
        academic_integrity: null,
        disabilities: null,
        office_hours: null,
      },
      special_topics: [],
      academic_structure: {
        title: safeTitle,
        subject: this.safeString(workspace) || 'General',
        syllabus_overview: 'Partial extraction only. Faculty review recommended.',
        chapters: [chapter],
        learning_objectives: chapter.learning_objectives,
        important_keywords: keyTerms,
      },
      selector_payload: {
        subject: this.safeString(workspace) || 'General',
        chapters: [
          {
            id: chapter.id,
            title: chapter.title,
            subtopics: chapter.subtopics,
            topics: chapter.topics,
            keywords: chapter.keywords,
          },
        ],
      },
      rag_metadata: {
        subject: this.safeString(workspace) || 'General',
        overview: 'Partial extraction only. Use source handout directly for verification.',
        top_keywords: keyTerms,
        chapter_tags: [chapter.title],
        objective_tags: chapter.learning_objectives,
      },
      extraction_metadata: {
        source_document: safeTitle,
        workspace: this.safeString(workspace) || 'default',
        extracted_at: new Date().toISOString(),
        confidence_score: 38,
        confidence_label: 'low',
        used_ai: Boolean(options?.usedAi),
        partial_structure: true,
        processing_ms: 0,
        failure_reason: options?.failureReason || 'Fallback extraction path',
      },
    };
  }

  private safeHostName(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./i, '');
    } catch {
      return 'online-resource';
    }
  }

  private chunkArray<T>(arr: T[], chunkSize: number): T[][] {
    if (chunkSize <= 0) return [arr];
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += chunkSize) {
      out.push(arr.slice(i, i + chunkSize));
    }
    return out;
  }

  private parseOrdinal(value: string): number | null {
    const raw = String(value || '').trim();
    if (!raw) return null;

    const numeric = Number(raw);
    if (Number.isFinite(numeric)) return numeric;

    const romanMap: Record<string, number> = {
      i: 1,
      ii: 2,
      iii: 3,
      iv: 4,
      v: 5,
      vi: 6,
      vii: 7,
      viii: 8,
      ix: 9,
      x: 10,
      xi: 11,
      xii: 12,
    };

    const normalized = raw.toLowerCase();
    return romanMap[normalized] || null;
  }

  private makeSlug(input: string, fallback: string): string {
    const slug = String(input || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 50);

    return slug || fallback;
  }

  private safeString(value: any): string {
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return '';
  }

  private asStringArray(value: any): string[] {
    if (!Array.isArray(value)) {
      if (typeof value === 'string') {
        return value
          .split(/\n|,|;/)
          .map((entry) => entry.trim())
          .filter((entry) => entry.length > 0);
      }
      return [];
    }

    return value
      .map((entry) => this.safeString(entry))
      .filter((entry) => entry.length > 0);
  }

  private uniqueCleanList(input: string[], limit: number): string[] {
    const seen = new Set<string>();
    const out: string[] = [];

    for (const entryRaw of input || []) {
      const entry = String(entryRaw || '').replace(/\s+/g, ' ').trim();
      if (entry.length < 2) continue;

      const key = this.normalizeKey(entry);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      out.push(entry);
      if (out.length >= limit) break;
    }

    return out;
  }

  private dedupeBy<T>(input: T[], keyFn: (value: T) => string): T[] {
    const seen = new Set<string>();
    const out: T[] = [];

    input.forEach((value) => {
      const key = keyFn(value);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(value);
    });

    return out;
  }

  private normalizeKey(value: string): string {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  private boundToRange(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.min(max, value));
  }

  private escapeRegex(value: string): string {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

interface AiRefinementResult {
  usedAi: boolean;
  draft: ExtractionDraft | null;
  confidenceHint: number | null;
}

interface ExtractionDraft {
  title: string;
  subject: string;
  syllabus_overview: string;
  chapters: AcademicChapter[];
  learning_objectives: string[];
  important_keywords: string[];
  source_quality: {
    line_count: number;
    has_headings: boolean;
    has_objectives: boolean;
  };
}

interface AcademicChapter {
  id: string;
  title: string;
  chapter_number: number;
  topics: string[];
  subtopics: string[];
  learning_objectives: string[];
  keywords: string[];
  confidence: number;
}

export interface HandoutExtractionResult {
  course_overview: {
    course_name: string;
    course_code: string | null;
    course_title: string;
    credits: string | null;
    level: string;
    prerequisites: string[];
    duration: string;
  };
  learning_objectives: string[];
  modules: {
    module_name: string;
    module_number: number;
    duration: string;
    topics: string[];
    key_concepts: string[];
    learning_outcomes: string[];
  }[];
  weightage: {
    component: string;
    weightage_percentage: number;
    total_marks: number;
    description: string;
  }[];
  textbooks: {
    title: string;
    author: string;
    edition: string | null;
    isbn: string | null;
    publication_year: number | null;
    relevant_chapters: string[];
  }[];
  reference_books: {
    title: string;
    author: string;
    type: string;
    relevance: string;
  }[];
  online_resources: {
    name: string;
    url: string | null;
    description: string;
    access_type: string;
  }[];
  assessment_methods: {
    type: string;
    format: string;
    duration: string | null;
    description: string;
  }[];
  evaluation_criteria: {
    criteria: string;
    excellent: string;
    good: string;
    satisfactory: string;
    needs_improvement: string;
  }[];
  course_policies: {
    attendance: string | null;
    late_submission: string | null;
    academic_integrity: string | null;
    disabilities: string | null;
    office_hours: string | null;
  };
  special_topics: string[];
  academic_structure: {
    title: string;
    subject: string;
    syllabus_overview: string;
    chapters: {
      id: string;
      title: string;
      chapter_number: number;
      topics: string[];
      subtopics: string[];
      learning_objectives: string[];
      keywords: string[];
      confidence: number;
    }[];
    learning_objectives: string[];
    important_keywords: string[];
  };
  selector_payload: {
    subject: string;
    chapters: {
      id: string;
      title: string;
      subtopics: string[];
      topics: string[];
      keywords: string[];
    }[];
  };
  rag_metadata: {
    subject: string;
    overview: string;
    top_keywords: string[];
    chapter_tags: string[];
    objective_tags: string[];
  };
  extraction_metadata: {
    source_document: string;
    workspace: string;
    extracted_at: string;
    confidence_score: number;
    confidence_label: 'low' | 'medium' | 'high';
    used_ai: boolean;
    partial_structure: boolean;
    processing_ms: number;
    failure_reason?: string;
  };
}
