import { useState, useCallback, useMemo } from 'react';
import { api, toSafeArray, toSafeRecord, toSafeString } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { normalizeHandoutExtractionResult } from '@/hooks/useHandoutExtraction';

/**
 * Syllabus Data Structure
 * Represents extracted course structure with modules and topics
 */
export interface ExtractedSyllabus {
  course_name: string;
  course_code: string | null;
  course_description: string;
  modules: Array<{
    id: string;
    name: string;
    description: string;
    topics: string[];
    learning_objectives: string[];
    order: number;
  }>;
  all_topics: Array<{
    name: string;
    module_id: string;
    difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
    key_concepts: string[];
  }>;
  learning_objectives: string[];
}

export interface SyllabusSelectionModel {
  subject: string;
  chapterOptions: string[];
  subtopicMap: Record<string, string[]>;
  allTopics: string[];
  learningObjectives: string[];
}

export interface SyllabusHookState {
  loading: boolean;
  operation: 'idle' | 'extract' | 'topics' | 'syllabus' | 'learning-path';
  retries: number;
  lastUpdatedAt: string | null;
  error: string | null;
}

export interface SyllabusSourceFile {
  id?: string;
  title: string;
  workspace?: string;
  fileType?: string;
}

export interface NormalizedSyllabusStructure {
  subject: string;
  chapters: string[];
  subtopicsByChapter: Record<string, string[]>;
  sourceFile: SyllabusSourceFile;
  extractionConfidence: number;
  hasStructure: boolean;
}

const uniqueStrings = (values: unknown[]): string[] => {
  const set = new Set<string>();
  for (const value of values) {
    const normalized = toSafeString(value).trim();
    if (!normalized) continue;
    set.add(normalized);
  }
  return Array.from(set);
};

const uniqueNormalizedStrings = (values: string[]): string[] => {
  const map = new Map<string, string>();

  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!map.has(key)) {
      map.set(key, trimmed);
    }
  }

  return Array.from(map.values());
};

const parseJsonLike = (value: unknown): unknown => {
  if (value == null) return null;
  if (typeof value === 'object') return value;
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const clampConfidence = (value: unknown): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(parsed, 100));
};

const parseChaptersFromText = (value: unknown): Array<{ name: string; subtopics: string[] }> => {
  const raw = toSafeString(value).trim();
  if (!raw) return [];

  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const chapters: Array<{ name: string; subtopics: string[] }> = [];
  let current: { name: string; subtopics: string[] } | null = null;

  for (const line of lines) {
    const looksLikeHeader = /^(module|chapter|unit|section|part|week)\s+[\dxvi-]+[\s:.-]*/i.test(line)
      || /^\d+[.)]\s+/.test(line);

    if (looksLikeHeader) {
      if (current) chapters.push(current);
      current = { name: line, subtopics: [] };
      continue;
    }

    if (!current) {
      current = { name: 'General', subtopics: [] };
    }

    current.subtopics.push(line.replace(/^[-*•]\s*/, '').trim());
  }

  if (current) chapters.push(current);
  return chapters;
};

const toStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return uniqueStrings(value);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return uniqueStrings(parsed);
        }
      } catch {
        // Fall through.
      }
    }

    return uniqueStrings(
      trimmed
        .split(/\n|,/g)
        .map((entry) => entry.trim())
        .filter(Boolean),
    );
  }

  return [];
};

const normalizeExtractedSyllabus = (payload: unknown, fallback?: { workspace?: string }): ExtractedSyllabus => {
  const root = toSafeRecord(payload);
  const syllabus = toSafeRecord(root.syllabus || payload);

  const modules = toSafeArray<unknown>(syllabus.modules).map((module, idx) => {
    const mod = toSafeRecord(module);
    return {
      id: toSafeString(mod.id, `module-${idx + 1}`),
      name: toSafeString(mod.name, `Module ${idx + 1}`),
      description: toSafeString(mod.description),
      topics: toStringList(mod.topics),
      learning_objectives: toStringList(mod.learning_objectives),
      order: Number.isFinite(Number(mod.order)) ? Number(mod.order) : idx + 1,
    };
  });

  const allTopicsRaw = toSafeArray<unknown>(syllabus.all_topics).map((topic) => {
    const entry = toSafeRecord(topic);
    const normalizedDifficulty = toSafeString(entry.difficulty, 'Intermediate');
    const difficulty =
      normalizedDifficulty === 'Foundational'
      || normalizedDifficulty === 'Advanced'
      || normalizedDifficulty === 'Intermediate'
        ? normalizedDifficulty
        : 'Intermediate';

    return {
      name: toSafeString(entry.name),
      module_id: toSafeString(entry.module_id),
      difficulty,
      key_concepts: toStringList(entry.key_concepts),
    } as ExtractedSyllabus['all_topics'][number];
  });

  const moduleTopics = uniqueStrings(modules.flatMap((module) => module.topics));
  const normalizedAllTopics = allTopicsRaw.length > 0
    ? allTopicsRaw.filter((topic) => topic.name.length > 0)
    : moduleTopics.map((topic, index) => ({
        name: topic,
        module_id: modules[0]?.id || `module-${index + 1}`,
        difficulty: 'Intermediate' as const,
        key_concepts: [],
      }));

  const learningObjectives = uniqueStrings([
    ...toStringList(syllabus.learning_objectives),
    ...modules.flatMap((module) => module.learning_objectives),
  ]);

  return {
    course_name: toSafeString(
      syllabus.course_name || syllabus.course_title,
      fallback?.workspace || 'Course',
    ),
    course_code: toSafeString(syllabus.course_code) || null,
    course_description: toSafeString(syllabus.course_description),
    modules,
    all_topics: normalizedAllTopics,
    learning_objectives: learningObjectives,
  };
};

const toStructureFromExtractedSyllabus = (
  syllabus: ExtractedSyllabus,
  sourceFile?: SyllabusSourceFile,
): NormalizedSyllabusStructure => {
  const chapters = uniqueNormalizedStrings(syllabus.modules.map((module) => module.name));

  const subtopicsByChapter = syllabus.modules.reduce<Record<string, string[]>>((acc, module) => {
    const chapter = toSafeString(module.name).trim();
    if (!chapter) return acc;
    acc[chapter] = uniqueNormalizedStrings(module.topics.map((topic) => toSafeString(topic)));
    return acc;
  }, {});

  const hasStructure = chapters.length > 0 || Object.keys(subtopicsByChapter).length > 0;

  return {
    subject: toSafeString(syllabus.course_name, sourceFile?.workspace || 'Unknown Subject'),
    chapters,
    subtopicsByChapter,
    sourceFile: sourceFile || {
      title: 'Knowledge Base File',
      workspace: toSafeString(syllabus.course_name) || undefined,
    },
    extractionConfidence: hasStructure ? 80 : 0,
    hasStructure,
  };
};

const normalizeStructuredSyllabus = (
  source: {
    workspace?: string;
    sourceFile?: SyllabusSourceFile;
    chaptersStructure?: unknown;
    syllabusModules?: unknown;
    chaptersText?: unknown;
    parseStatus?: string;
    confidence?: unknown;
  },
): NormalizedSyllabusStructure => {
  const structuredCandidates: Array<{ name: string; subtopics: string[] }> = [];

  const chaptersStructure = toSafeRecord(parseJsonLike(source.chaptersStructure));
  const syllabusModules = toSafeRecord(parseJsonLike(source.syllabusModules));

  const chapterLists = [
    toSafeArray<unknown>(chaptersStructure.chapters),
    toSafeArray<unknown>(syllabusModules.chapters),
    toSafeArray<unknown>(syllabusModules.modules),
  ];

  for (const list of chapterLists) {
    for (const entry of list) {
      const row = toSafeRecord(entry);
      const chapterName = toSafeString(
        row.name || row.chapter_name || row.module_name || row.id,
      ).trim();
      if (!chapterName) continue;

      const subtopics = uniqueNormalizedStrings(
        toStringList(row.subtopics).concat(toStringList(row.topics)).map((value) => toSafeString(value)),
      );

      structuredCandidates.push({
        name: chapterName,
        subtopics,
      });
    }
  }

  const fromText = parseChaptersFromText(source.chaptersText);
  structuredCandidates.push(...fromText);

  const chapterMap = new Map<string, { name: string; subtopics: string[] }>();
  for (const chapter of structuredCandidates) {
    const chapterName = toSafeString(chapter.name).trim();
    if (!chapterName) continue;

    const key = chapterName.toLowerCase();
    if (!chapterMap.has(key)) {
      chapterMap.set(key, { name: chapterName, subtopics: [] });
    }

    const existing = chapterMap.get(key);
    if (!existing) continue;

    existing.subtopics = uniqueNormalizedStrings([
      ...existing.subtopics,
      ...chapter.subtopics.map((subtopic) => toSafeString(subtopic)),
    ]);
  }

  const chapters = Array.from(chapterMap.values()).map((entry) => entry.name);
  const subtopicsByChapter = Array.from(chapterMap.values()).reduce<Record<string, string[]>>((acc, entry) => {
    acc[entry.name] = entry.subtopics;
    return acc;
  }, {});

  const hasStructure = chapters.length > 0 || Object.keys(subtopicsByChapter).length > 0;
  const parseStatus = toSafeString(source.parseStatus).toLowerCase();

  let extractionConfidence = clampConfidence(source.confidence);
  if (extractionConfidence === 0) {
    if (hasStructure && (parseStatus === 'completed' || parseStatus === 'cached')) extractionConfidence = 85;
    else if (hasStructure) extractionConfidence = 60;
    else extractionConfidence = 0;
  }

  return {
    subject: toSafeString(
      chaptersStructure.courseName
      || chaptersStructure.course_name
      || syllabusModules.courseName
      || syllabusModules.course_name,
      source.workspace || 'Unknown Subject',
    ),
    chapters,
    subtopicsByChapter,
    sourceFile: source.sourceFile || {
      title: 'Knowledge Base File',
      workspace: source.workspace,
    },
    extractionConfidence,
    hasStructure,
  };
};

const normalizeLearningPath = (payload: unknown): Record<string, unknown> | null => {
  const record = toSafeRecord(payload);
  const candidate = toSafeRecord(record.learningPath || record.learning_path || payload);
  return Object.keys(candidate).length > 0 ? candidate : null;
};

const toErrorMessage = (error: unknown, fallback: string) =>
  toSafeString((error as { message?: string })?.message, fallback);

const isNotFoundError = (error: unknown) => Number((error as { statusCode?: number })?.statusCode) === 404;

/**
 * Hook for managing syllabus extraction and topic retrieval
 * Intelligently handles syllabus data from knowledge base handouts
 */
export const useSyllabusExtraction = () => {
  const { toast } = useToast();
  const [syllabusData, setSyllabusData] = useState<ExtractedSyllabus | null>(null);
  const [syllabusStructure, setSyllabusStructure] = useState<NormalizedSyllabusStructure | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operation, setOperation] = useState<SyllabusHookState['operation']>('idle');
  const [retries, setRetries] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const selectionModel: SyllabusSelectionModel | null = useMemo(() => {
    if (!syllabusData && !syllabusStructure) return null;

    if (syllabusStructure) {
      const allTopics = uniqueNormalizedStrings(
        Object.values(syllabusStructure.subtopicsByChapter).flatMap((list) => list),
      );

      return {
        subject: syllabusStructure.subject,
        chapterOptions: syllabusStructure.chapters,
        subtopicMap: syllabusStructure.subtopicsByChapter,
        allTopics,
        learningObjectives: syllabusData?.learning_objectives || [],
      };
    }

    if (!syllabusData) return null;

    const chapterOptions = syllabusData.modules.map((module) => module.name);
    const subtopicMap = syllabusData.modules.reduce<Record<string, string[]>>((acc, module) => {
      acc[module.name] = module.topics;
      return acc;
    }, {});

    const allTopics = uniqueStrings([
      ...syllabusData.all_topics.map((topic) => topic.name),
      ...syllabusData.modules.flatMap((module) => module.topics),
    ]);

    return {
      subject: syllabusData.course_name,
      chapterOptions,
      subtopicMap,
      allTopics,
      learningObjectives: syllabusData.learning_objectives,
    };
  }, [syllabusData]);

  const state: SyllabusHookState = {
    loading,
    operation,
    retries,
    lastUpdatedAt,
    error,
  };

  const applySyllabusData = useCallback((payload: unknown, fallback?: { workspace?: string }) => {
    const normalized = normalizeExtractedSyllabus(payload, fallback);
    setSyllabusData(normalized);

    const topicList = uniqueStrings([
      ...normalized.all_topics.map((topic) => topic.name),
      ...normalized.modules.flatMap((module) => module.topics),
    ]);

    setTopics(topicList);
    setLastUpdatedAt(new Date().toISOString());
    setSyllabusStructure(
      toStructureFromExtractedSyllabus(normalized, {
        title: toSafeString((toSafeRecord(payload).documentTitle), 'Knowledge Base File'),
        workspace: fallback?.workspace,
      }),
    );
    return normalized;
  }, []);

  const deriveSyllabusFromKbFile = useCallback(
    async (kbItemId: string, workspace?: string): Promise<NormalizedSyllabusStructure> => {
      const raw = await api<unknown>(`/knowledge-base/${kbItemId}`);
      const item = toSafeRecord(raw);

      const baseStructure = normalizeStructuredSyllabus({
        workspace: workspace || toSafeString(item.workspace),
        sourceFile: {
          id: toSafeString(item.id) || kbItemId,
          title: toSafeString(item.title || item.file_name, 'Knowledge Base File'),
          workspace: toSafeString(item.workspace) || workspace || undefined,
          fileType: toSafeString(item.file_type) || undefined,
        },
        chaptersStructure: item.chapters_structure,
        syllabusModules: item.syllabus_modules,
        chaptersText: item.chapters,
        parseStatus: toSafeString(item.parse_status),
      });

      if (baseStructure.hasStructure) {
        return baseStructure;
      }

      // Fallback: derive structure from handout extraction endpoint.
      const extractRaw = await api<unknown>(`/knowledge-base/handout/${kbItemId}/extract-full${workspace ? `?workspace=${encodeURIComponent(workspace)}` : ''}`);
      const normalizedHandout = normalizeHandoutExtractionResult(extractRaw, {
        title: toSafeString(item.title || item.file_name, 'Knowledge Base File'),
        subject: workspace || toSafeString(item.workspace),
        parseStatus: toSafeString(item.parse_status),
        itemId: kbItemId,
      });

      const derived: NormalizedSyllabusStructure = {
        subject: normalizedHandout.subject,
        chapters: uniqueNormalizedStrings(normalizedHandout.chapters.map((chapter) => chapter.title)),
        subtopicsByChapter: normalizedHandout.chapters.reduce<Record<string, string[]>>((acc, chapter) => {
          acc[chapter.title] = uniqueNormalizedStrings(chapter.subtopics);
          return acc;
        }, {}),
        sourceFile: {
          id: kbItemId,
          title: normalizedHandout.title,
          workspace: workspace || toSafeString(item.workspace) || undefined,
          fileType: toSafeString(item.file_type) || undefined,
        },
        extractionConfidence: clampConfidence(normalizedHandout.confidence),
        hasStructure: normalizedHandout.chapters.length > 0,
      };

      return derived;
    },
    [],
  );

  const applyStructure = useCallback((structure: NormalizedSyllabusStructure) => {
    setSyllabusStructure(structure);

    const allTopics = uniqueNormalizedStrings(
      Object.values(structure.subtopicsByChapter).flatMap((subtopics) => subtopics),
    );
    setTopics(allTopics);
    setLastUpdatedAt(new Date().toISOString());

    // Keep legacy syllabusData populated for older consumers.
    const syntheticSyllabus: ExtractedSyllabus = {
      course_name: structure.subject,
      course_code: null,
      course_description: '',
      modules: structure.chapters.map((chapter, index) => ({
        id: `module-${index + 1}`,
        name: chapter,
        description: '',
        topics: structure.subtopicsByChapter[chapter] || [],
        learning_objectives: [],
        order: index + 1,
      })),
      all_topics: allTopics.map((topic, index) => ({
        name: topic,
        module_id: `module-${index + 1}`,
        difficulty: 'Intermediate',
        key_concepts: [],
      })),
      learning_objectives: [],
    };

    setSyllabusData(syntheticSyllabus);
    return syntheticSyllabus;
  }, []);

  /**
   * Extract syllabus from a document
   * Sends content to backend for AI extraction and storage in memory
   */
  const extractSyllabus = useCallback(
    async (
      kbItemId: string,
      documentContent: string,
      documentTitle: string,
      workspace: string
    ) => {
      if (!documentContent || documentContent.length < 100) {
        toast({
          title: 'Document too small',
          description: 'Please provide a more substantial document for analysis',
          variant: 'destructive',
        });
        return false;
      }

      setLoading(true);
      setError(null);
      setOperation('extract');

      try {
        const raw = await api<unknown>('/assessment/extract-syllabus', {
          method: 'POST',
          body: JSON.stringify({
            kbItemId,
            documentContent: documentContent.slice(0, 50000), // Limit to 50K chars
            documentTitle,
            workspace,
          }),
        });

        const data = toSafeRecord(raw);
        const normalized = applySyllabusData(data, { workspace });
        const stats = toSafeRecord(data.stats);

        if (normalized.modules.length > 0 || normalized.all_topics.length > 0) {
          toast({
            title: 'Syllabus Extracted!',
            description: `Found ${normalized.modules.length} modules and ${Number(stats.topicsExtracted || normalized.all_topics.length)} topics`,
          });
          return true;
        }

        throw new Error('Invalid response format');
      } catch (err: unknown) {
        const errorMsg = toErrorMessage(err, 'Failed to extract syllabus');
        setError(errorMsg);
        toast({
          title: 'Extraction Failed',
          description: errorMsg,
          variant: 'destructive',
        });
        return false;
      } finally {
        setLoading(false);
        setOperation('idle');
      }
    },
    [toast, applySyllabusData],
  );

  /**
   * Fetch topics for a knowledge base item from AI memory
   * Topics are previously extracted and cached
   */
  const fetchKBTopics = useCallback(
    async (kbItemId: string, workspace: string, difficulty?: string) => {
      setLoading(true);
      setError(null);
      setOperation('topics');

      try {
        const structure = await deriveSyllabusFromKbFile(kbItemId, workspace);
        if (structure.hasStructure) {
          applyStructure(structure);

          if (difficulty) {
            // Difficulty is not always encoded in KB structure; return full deduped list.
            const all = uniqueNormalizedStrings(Object.values(structure.subtopicsByChapter).flatMap((list) => list));
            return all;
          }

          const all = uniqueNormalizedStrings(Object.values(structure.subtopicsByChapter).flatMap((list) => list));
          return all;
        }

        const params = new URLSearchParams({
          workspace,
          ...(difficulty && { difficulty }),
        });

        const raw = await api<unknown>(
          `/assessment/kb/${kbItemId}/topics?${params}`,
          { method: 'GET' },
        );

        const data = toSafeRecord(raw);
        const topicList = uniqueStrings(toSafeArray<unknown>(data.topics));

        if (topicList.length > 0) {
          setTopics(topicList);
          setLastUpdatedAt(new Date().toISOString());
          return topicList;
        }

        // Fall through to handout extraction fallback.
      } catch {
        // Fall through to handout extraction fallback.
      }

      try {
        const rawFallback = await api<unknown>(`/knowledge-base/handout/${kbItemId}/topics${difficulty ? `?level=${difficulty.toLowerCase()}` : ''}`);
        const fallbackRecord = toSafeRecord(rawFallback);
        const fallbackTopics = uniqueStrings(toSafeArray<unknown>(fallbackRecord.topics));

        if (fallbackTopics.length > 0) {
          setTopics(fallbackTopics);
          setLastUpdatedAt(new Date().toISOString());
          return fallbackTopics;
        }
      } catch {
        // Continue to extract-full fallback.
      }

      try {
        const extractRaw = await api<unknown>(`/knowledge-base/handout/${kbItemId}/extract-full?workspace=${encodeURIComponent(workspace)}`);
        const normalized = normalizeHandoutExtractionResult(extractRaw, {
          subject: workspace,
          itemId: kbItemId,
        });
        setTopics(normalized.subtopics);
        setLastUpdatedAt(new Date().toISOString());
        return normalized.subtopics;
      } catch (err: unknown) {
        const errorMsg = toErrorMessage(err, 'Failed to fetch topics');
        setError(errorMsg);
        return [];
      } finally {
        setLoading(false);
        setOperation('idle');
      }
    },
    [],
  );

  const retryFetchKBTopics = useCallback(
    async (kbItemId: string, workspace: string, difficulty?: string) => {
      setRetries((prev) => prev + 1);
      return fetchKBTopics(kbItemId, workspace, difficulty);
    },
    [fetchKBTopics],
  );

  /**
   * Fetch complete syllabus from AI memory
   */
  const fetchSyllabus = useCallback(
    async (kbItemId: string, workspace: string) => {
      setLoading(true);
      setError(null);
      setOperation('syllabus');

      try {
        const structure = await deriveSyllabusFromKbFile(kbItemId, workspace);
        if (structure.hasStructure) {
          const synthetic = applyStructure(structure);
          return synthetic;
        }

        const raw = await api<unknown>(
          `/assessment/kb/${kbItemId}/syllabus?workspace=${workspace}`,
          { method: 'GET' },
        );

        const data = toSafeRecord(raw);
        const normalized = applySyllabusData(data, { workspace });

        if (normalized.modules.length > 0) {
          return normalized;
        }

        // Fall through to handout extraction fallback.
      } catch (err: unknown) {
        if (!isNotFoundError(err)) {
          setError(toErrorMessage(err, 'Failed to fetch syllabus'));
        }
      }

      try {
        const rawFallback = await api<unknown>(
          `/knowledge-base/handout/${kbItemId}/extract-full?workspace=${encodeURIComponent(workspace)}`,
        );
        const normalizedHandout = normalizeHandoutExtractionResult(rawFallback, {
          subject: workspace,
          itemId: kbItemId,
        });

        const synthesized: ExtractedSyllabus = {
          course_name: normalizedHandout.subject,
          course_code: null,
          course_description: normalizedHandout.syllabusOverview,
          modules: normalizedHandout.chapters.map((chapter, index) => ({
            id: chapter.id,
            name: chapter.title,
            description: '',
            topics: chapter.subtopics,
            learning_objectives: chapter.learningObjectives,
            order: index + 1,
          })),
          all_topics: normalizedHandout.subtopics.map((topic, index) => ({
            name: topic,
            module_id: normalizedHandout.chapters[0]?.id || `module-${index + 1}`,
            difficulty: 'Intermediate',
            key_concepts: [],
          })),
          learning_objectives: normalizedHandout.learningObjectives,
        };

        setSyllabusData(synthesized);
        setSyllabusStructure({
          subject: synthesized.course_name,
          chapters: synthesized.modules.map((module) => module.name),
          subtopicsByChapter: synthesized.modules.reduce<Record<string, string[]>>((acc, module) => {
            acc[module.name] = uniqueNormalizedStrings(module.topics);
            return acc;
          }, {}),
          sourceFile: {
            id: kbItemId,
            title: 'Knowledge Base File',
            workspace,
          },
          extractionConfidence: clampConfidence(normalizedHandout.confidence),
          hasStructure: synthesized.modules.length > 0,
        });
        setTopics(normalizedHandout.subtopics);
        setLastUpdatedAt(new Date().toISOString());
        return synthesized;
      } catch (err: unknown) {
        const message = toErrorMessage(err, 'Failed to fetch syllabus');
        setError(message);
        return null;
      } finally {
        setLoading(false);
        setOperation('idle');
      }
    },
    [applySyllabusData, applyStructure, deriveSyllabusFromKbFile],
  );

  const retryFetchSyllabus = useCallback(
    async (kbItemId: string, workspace: string) => {
      setRetries((prev) => prev + 1);
      return fetchSyllabus(kbItemId, workspace);
    },
    [fetchSyllabus],
  );

  /**
   * Generate learning path for selected topics
   */
  const generateLearningPath = useCallback(
    async (
      kbItemId: string,
      selectedTopics: string[],
      workspace: string
    ) => {
      setLoading(true);
      setError(null);
      setOperation('learning-path');

      try {
        const raw = await api<unknown>('/assessment/learning-path', {
          method: 'POST',
          body: JSON.stringify({
            kbItemId,
            selectedTopics,
            workspace,
          }),
        });

        const learningPath = normalizeLearningPath(raw);

        if (learningPath) {
          return learningPath;
        }

        throw new Error('Invalid response format');
      } catch (err: unknown) {
        const errorMsg = toErrorMessage(err, 'Failed to generate learning path');
        setError(errorMsg);
        toast({
          title: 'Learning Path Failed',
          description: errorMsg,
          variant: 'destructive',
        });
        return null;
      } finally {
        setLoading(false);
        setOperation('idle');
      }
    },
    [toast],
  );

  /**
   * Clear local state
   */
  const clearData = useCallback(() => {
    setSyllabusData(null);
    setSyllabusStructure(null);
    setTopics([]);
    setError(null);
    setOperation('idle');
    setRetries(0);
    setLastUpdatedAt(null);
  }, []);

  return {
    syllabusData,
    syllabusStructure,
    selectionModel,
    state,
    topics,
    loading,
    error,
    extractSyllabus,
    fetchKBTopics,
    retryFetchKBTopics,
    fetchSyllabus,
    retryFetchSyllabus,
    generateLearningPath,
    clearData,
  };
};
