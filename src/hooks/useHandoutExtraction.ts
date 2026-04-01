import { useState, useCallback, useMemo } from 'react';
import { api, toSafeArray, toSafeRecord, toSafeString } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

/**
 * Comprehensive Handout Data Structure
 */
export interface HandoutExtractionData {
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
  extraction_metadata: {
    source_document: string;
    workspace: string;
    extracted_at: string;
    confidence_score: number;
  };
}

export interface AssessmentInfo {
  weightage: HandoutExtractionData['weightage'];
  assessment_methods: HandoutExtractionData['assessment_methods'];
  evaluation_criteria: HandoutExtractionData['evaluation_criteria'];
  weightage_summary: string;
}

export interface ResourcesInfo {
  textbooks: HandoutExtractionData['textbooks'];
  reference_books: HandoutExtractionData['reference_books'];
  online_resources: HandoutExtractionData['online_resources'];
  summary: {
    textbooks: string[];
    resources: string[];
  };
}

export interface TopicResponse {
  success?: boolean;
  itemId?: string;
  item_title?: string;
  level?: string;
  topics: string[];
  module_count?: number;
  total_topics?: number;
}

export type HandoutExtractionStatus = 'idle' | 'processing' | 'partial' | 'completed' | 'failed';

export interface NormalizedHandoutChapter {
  id: string;
  title: string;
  subtopics: string[];
  learningObjectives: string[];
  keywords: string[];
}

export interface NormalizedHandoutExtraction {
  title: string;
  subject: string;
  syllabusOverview: string;
  chapters: NormalizedHandoutChapter[];
  subtopics: string[];
  learningObjectives: string[];
  keywords: string[];
  confidence: number;
  extractionStatus: HandoutExtractionStatus;
  sourceItemId?: string;
  raw: HandoutExtractionData | null;
}

export interface HandoutSelectionData {
  title: string;
  subject: string;
  chapterOptions: string[];
  subtopicMap: Record<string, string[]>;
  allSubtopics: string[];
  learningObjectives: string[];
  keywords: string[];
}

export interface HandoutExtractionState {
  status: HandoutExtractionStatus;
  loading: boolean;
  retrying: boolean;
  retries: number;
  lastUpdatedAt: string | null;
  error: string | null;
}

const uniqueStrings = (values: unknown[]): string[] => {
  const seen = new Set<string>();
  for (const raw of values) {
    const normalized = toSafeString(raw).trim();
    if (!normalized) continue;
    seen.add(normalized);
  }
  return Array.from(seen);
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
        // Fall back to comma/newline split.
      }
    }

    const splitValues = trimmed
      .split(/\n|,/g)
      .map((part) => part.trim())
      .filter(Boolean);
    return uniqueStrings(splitValues);
  }

  return [];
};

const statusFromSignals = (
  extracted: Record<string, unknown>,
  fallbackParseStatus: string,
): HandoutExtractionStatus => {
  const explicit = toSafeString(
    extracted.extraction_status || extracted.status || extracted.extractionStatus,
  ).toLowerCase();

  if (explicit === 'completed' || explicit === 'success') return 'completed';
  if (explicit === 'partial') return 'partial';
  if (explicit === 'failed' || explicit === 'error') return 'failed';
  if (explicit === 'processing' || explicit === 'pending' || explicit === 'parsing') return 'processing';

  if (fallbackParseStatus === 'processing' || fallbackParseStatus === 'pending') return 'processing';
  if (fallbackParseStatus === 'failed') return 'failed';

  const modules = toSafeArray(extracted.modules);
  const learningObjectives = toStringList(extracted.learning_objectives);

  if (modules.length > 0 && learningObjectives.length > 0) return 'completed';
  if (modules.length > 0 || learningObjectives.length > 0) return 'partial';
  return 'processing';
};

export const normalizeHandoutExtractionResult = (
  payload: unknown,
  fallback?: {
    title?: string;
    subject?: string;
    parseStatus?: string;
    itemId?: string;
  },
): NormalizedHandoutExtraction => {
  const root = toSafeRecord(payload);
  const extracted = toSafeRecord(root.extracted_data || root.extractedData || payload);
  const courseOverview = toSafeRecord(extracted.course_overview);
  const extractionMeta = toSafeRecord(extracted.extraction_metadata);

  const modules = toSafeArray<unknown>(extracted.modules);

  const chapters: NormalizedHandoutChapter[] = modules.map((module, index) => {
    const mod = toSafeRecord(module);
    const chapterTitle = toSafeString(
      mod.module_name || mod.name || mod.title,
      `Module ${index + 1}`,
    );

    return {
      id: toSafeString(mod.id, `module-${index + 1}`),
      title: chapterTitle,
      subtopics: toStringList(mod.topics),
      learningObjectives: toStringList(mod.learning_outcomes),
      keywords: toStringList(mod.key_concepts),
    };
  });

  const chapterTitles = chapters.map((c) => c.title);
  const allSubtopics = uniqueStrings(chapters.flatMap((c) => c.subtopics));
  const chapterObjectives = uniqueStrings(chapters.flatMap((c) => c.learningObjectives));
  const chapterKeywords = uniqueStrings(chapters.flatMap((c) => c.keywords));

  const rootLearningObjectives = toStringList(extracted.learning_objectives);
  const learningObjectives = uniqueStrings([...rootLearningObjectives, ...chapterObjectives]);

  const specialTopics = toStringList(extracted.special_topics);
  const keywords = uniqueStrings([...chapterKeywords, ...specialTopics, ...chapterTitles]);

  const subject = toSafeString(
    courseOverview.course_name || courseOverview.course_title || root.workspace || fallback?.subject,
    fallback?.subject || 'Unknown Subject',
  );

  const confidenceRaw = Number(
    extractionMeta.confidence_score
    ?? extracted.confidence
    ?? root.confidence
    ?? 0,
  );
  const confidence = Number.isFinite(confidenceRaw)
    ? Math.max(0, Math.min(confidenceRaw, 100))
    : 0;

  const fallbackParseStatus = toSafeString(fallback?.parseStatus, '').toLowerCase();
  const extractionStatus = statusFromSignals(extracted, fallbackParseStatus);

  const title = toSafeString(root.item_title || fallback?.title || extracted.title, 'Handout');
  const syllabusOverview = [
    `Subject: ${subject}`,
    chapterTitles.length > 0 ? `Chapters: ${chapterTitles.join(', ')}` : null,
    learningObjectives.length > 0 ? `Learning Objectives: ${learningObjectives.slice(0, 6).join('; ')}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  return {
    title,
    subject,
    syllabusOverview,
    chapters,
    subtopics: allSubtopics,
    learningObjectives,
    keywords,
    confidence,
    extractionStatus,
    sourceItemId: toSafeString(root.itemId || root.item_id || fallback?.itemId) || undefined,
    raw: Object.keys(extracted).length > 0 ? (extracted as unknown as HandoutExtractionData) : null,
  };
};

const normalizeAssessmentInfo = (payload: unknown): AssessmentInfo => {
  const record = toSafeRecord(payload);
  return {
    weightage: toSafeArray(record.weightage) as HandoutExtractionData['weightage'],
    assessment_methods: toSafeArray(record.assessment_methods) as HandoutExtractionData['assessment_methods'],
    evaluation_criteria: toSafeArray(record.evaluation_criteria) as HandoutExtractionData['evaluation_criteria'],
    weightage_summary: toSafeString(record.weightage_summary),
  };
};

const normalizeResourcesInfo = (payload: unknown): ResourcesInfo => {
  const record = toSafeRecord(payload);
  const summary = toSafeRecord(record.summary);
  return {
    textbooks: toSafeArray(record.textbooks) as HandoutExtractionData['textbooks'],
    reference_books: toSafeArray(record.reference_books) as HandoutExtractionData['reference_books'],
    online_resources: toSafeArray(record.online_resources) as HandoutExtractionData['online_resources'],
    summary: {
      textbooks: toStringList(summary.textbooks),
      resources: toStringList(summary.resources),
    },
  };
};

const normalizeTopicResponse = (payload: unknown): TopicResponse => {
  const record = toSafeRecord(payload);
  const topics = toStringList(record.topics);
  const moduleCountRaw = Number(record.module_count);
  const totalTopicsRaw = Number(record.total_topics);

  return {
    success: Boolean(record.success),
    itemId: toSafeString(record.itemId || record.item_id) || undefined,
    item_title: toSafeString(record.item_title) || undefined,
    level: toSafeString(record.level) || undefined,
    topics,
    module_count: Number.isFinite(moduleCountRaw) ? moduleCountRaw : undefined,
    total_topics: Number.isFinite(totalTopicsRaw) ? totalTopicsRaw : topics.length,
  };
};

const isParsingMessage = (message: string) => /not been parsed yet|still being processed|processing|parsing/i.test(message);

const toSafeErrorMessage = (error: unknown, fallback: string) => {
  return toSafeString((error as { message?: string })?.message, fallback);
};

/**
 * Custom hook for handout extraction and retrieval
 * Provides methods to:
 * - Extract full handout information
 * - Get topics by difficulty level
 * - Get assessment/weightage information
 * - Get textbooks and references
 */
export const useHandoutExtraction = () => {
  const { toast } = useToast();
  const [extractedData, setExtractedData] = useState<HandoutExtractionData | null>(null);
  const [normalizedExtraction, setNormalizedExtraction] = useState<NormalizedHandoutExtraction | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [assessmentInfo, setAssessmentInfo] = useState<AssessmentInfo | null>(null);
  const [resourcesInfo, setResourcesInfo] = useState<ResourcesInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractionStatus, setExtractionStatus] = useState<HandoutExtractionStatus>('idle');
  const [retryCount, setRetryCount] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const selectionData: HandoutSelectionData | null = useMemo(() => {
    if (!normalizedExtraction) return null;

    const subtopicMap = normalizedExtraction.chapters.reduce<Record<string, string[]>>((acc, chapter) => {
      acc[chapter.title] = chapter.subtopics;
      return acc;
    }, {});

    return {
      title: normalizedExtraction.title,
      subject: normalizedExtraction.subject,
      chapterOptions: normalizedExtraction.chapters.map((chapter) => chapter.title),
      subtopicMap,
      allSubtopics: normalizedExtraction.subtopics,
      learningObjectives: normalizedExtraction.learningObjectives,
      keywords: normalizedExtraction.keywords,
    };
  }, [normalizedExtraction]);

  const extractionState: HandoutExtractionState = {
    status: extractionStatus,
    loading,
    retrying,
    retries: retryCount,
    lastUpdatedAt,
    error,
  };

  const applyExtraction = useCallback((payload: unknown, fallback?: { title?: string; subject?: string; parseStatus?: string; itemId?: string }) => {
    const normalized = normalizeHandoutExtractionResult(payload, fallback);
    setNormalizedExtraction(normalized);
    setExtractedData(normalized.raw);
    setTopics(normalized.subtopics);
    setExtractionStatus(normalized.extractionStatus);
    setLastUpdatedAt(new Date().toISOString());
    return normalized;
  }, []);

  const fetchHandoutMeta = useCallback(async (itemId: string) => {
    try {
      const raw = await api<unknown>(`/knowledge-base/${itemId}`);
      const item = toSafeRecord(raw);
      return {
        title: toSafeString(item.title, 'Handout'),
        subject: toSafeString(item.workspace, 'Unknown Subject'),
        parseStatus: toSafeString(item.parse_status, '').toLowerCase(),
      };
    } catch {
      return {
        title: 'Handout',
        subject: 'Unknown Subject',
        parseStatus: '',
      };
    }
  }, []);

  const requestExtraction = useCallback(
    async (
      itemId: string,
      workspace?: string,
      options?: { silent?: boolean; throwOnError?: boolean },
    ): Promise<NormalizedHandoutExtraction | null> => {
      setLoading(true);
      setError(null);

      try {
        const meta = await fetchHandoutMeta(itemId);

        const raw = await api<unknown>(
          `/knowledge-base/handout/${itemId}/extract-full${workspace ? `?workspace=${workspace}` : ''}`,
        );

        const normalized = applyExtraction(raw, {
          title: meta.title,
          subject: workspace || meta.subject,
          parseStatus: meta.parseStatus,
          itemId,
        });

        if (!options?.silent) {
          const descriptor = normalized.extractionStatus === 'partial' ? 'Partially extracted' : 'Extracted';
          toast({
            title: 'Handout extraction ready',
            description: `${descriptor} ${normalized.chapters.length} chapters and ${normalized.subtopics.length} subtopics.`,
          });
        }

        return normalized;
      } catch (err: unknown) {
        const message = toSafeErrorMessage(err, 'Failed to extract handout information');
        const isProcessing = isParsingMessage(message);

        setError(message);
        setExtractionStatus(isProcessing ? 'processing' : 'failed');

        if (!options?.silent) {
          toast({
            title: isProcessing ? 'Handout is still processing' : 'Extraction Error',
            description: message,
            variant: isProcessing ? 'default' : 'destructive',
          });
        }

        if (options?.throwOnError) {
          throw err;
        }

        return null;
      } finally {
        setLoading(false);
      }
    },
    [applyExtraction, fetchHandoutMeta, toast],
  );

  const retryExtraction = useCallback(
    async (itemId: string, workspace?: string): Promise<NormalizedHandoutExtraction | null> => {
      setRetrying(true);
      setRetryCount((prev) => prev + 1);

      try {
        await api(`/knowledge-base/${itemId}/retry-ingestion`, { method: 'POST' });
        setExtractionStatus('processing');
        toast({
          title: 'Retry started',
          description: 'Ingestion retry triggered. Re-checking extraction shortly.',
        });

        // Give backend ingestion/parsing a short warm-up before re-check.
        await new Promise((resolve) => window.setTimeout(resolve, 900));
        return await requestExtraction(itemId, workspace, { silent: true });
      } catch (err: unknown) {
        const message = toSafeErrorMessage(err, 'Failed to retry extraction');
        setError(message);
        setExtractionStatus('failed');
        toast({
          title: 'Retry failed',
          description: message,
          variant: 'destructive',
        });
        return null;
      } finally {
        setRetrying(false);
      }
    },
    [requestExtraction, toast],
  );

  /**
   *  Extract full handout information (modules, weightage, textbooks, etc.)
   */
  const extractFullHandoutInfo = useCallback(
    async (itemId: string, workspace?: string) => {
      const normalized = await requestExtraction(itemId, workspace);
      return normalized?.raw || null;
    },
    [requestExtraction],
  );

  /**
   * Get all topics from a handout, optionally filtered by difficulty level
   */
  const getTopics = useCallback(
    async (
      itemId: string,
      level?: 'foundational' | 'intermediate' | 'advanced'
    ) => {
      setLoading(true);
      setError(null);
      try {
        const url = `/knowledge-base/handout/${itemId}/topics${level ? `?level=${level}` : ''}`;
        const raw = await api<unknown>(url);
        const response = normalizeTopicResponse(raw);
        const normalizedTopics = response.topics;

        if (normalizedTopics.length > 0) {
          setTopics(normalizedTopics);
          toast({
            title: 'Topics Loaded',
            description: `Found ${normalizedTopics.length} topic${normalizedTopics.length !== 1 ? 's' : ''}`,
          });
          return normalizedTopics;
        }

        // Graceful partial fallback from normalized extraction, if present.
        if (normalizedExtraction?.subtopics?.length) {
          setTopics(normalizedExtraction.subtopics);
          return normalizedExtraction.subtopics;
        }

        setTopics([]);
        return [];
      } catch (err: unknown) {
        const errorMsg = toSafeErrorMessage(err, 'Failed to load topics');
        setError(errorMsg);

        // Fallback to already extracted partial data instead of hard-failing.
        if (normalizedExtraction?.subtopics?.length) {
          return normalizedExtraction.subtopics;
        }

        toast({ title: 'Error', description: errorMsg, variant: 'destructive' });
        return [];
      } finally {
        setLoading(false);
      }
    },
    [toast, normalizedExtraction],
  );

  /**
   * Get assessment information (weightage, assessment methods, evaluation criteria)
   */
  const getAssessmentInfo = useCallback(
    async (itemId: string) => {
      setLoading(true);
      setError(null);
      try {
        const raw = await api<unknown>(
          `/knowledge-base/handout/${itemId}/assessment-info`
        );

        const normalized = normalizeAssessmentInfo(raw);

        if (
          normalized.weightage.length > 0
          || normalized.assessment_methods.length > 0
          || normalized.evaluation_criteria.length > 0
        ) {
          setAssessmentInfo(normalized);
          return normalized;
        }

        // Graceful partial fallback based on extracted modules/objectives.
        if (normalizedExtraction) {
          const fallback: AssessmentInfo = {
            weightage: [],
            assessment_methods: [],
            evaluation_criteria: [],
            weightage_summary: normalizedExtraction.syllabusOverview,
          };
          setAssessmentInfo(fallback);
          return fallback;
        }

        return null;
      } catch (err: unknown) {
        const errorMsg = toSafeErrorMessage(err, 'Failed to load assessment information');
        setError(errorMsg);
        toast({
          title: 'Error',
          description: errorMsg,
          variant: 'destructive',
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast, normalizedExtraction],
  );

  /**
   * Get resources (textbooks, references, online resources)
   */
  const getResources = useCallback(
    async (itemId: string) => {
      setLoading(true);
      setError(null);
      try {
        const raw = await api<unknown>(
          `/knowledge-base/handout/${itemId}/resources`
        );

        const normalized = normalizeResourcesInfo(raw);

        if (
          normalized.textbooks.length > 0
          || normalized.reference_books.length > 0
          || normalized.online_resources.length > 0
        ) {
          setResourcesInfo(normalized);
          return normalized;
        }

        // Graceful fallback from keyword-based extraction.
        if (normalizedExtraction) {
          const fallback: ResourcesInfo = {
            textbooks: [],
            reference_books: [],
            online_resources: [],
            summary: {
              textbooks: [],
              resources: normalizedExtraction.keywords,
            },
          };
          setResourcesInfo(fallback);
          return fallback;
        }

        return null;
      } catch (err: unknown) {
        const errorMsg = toSafeErrorMessage(err, 'Failed to load resources');
        setError(errorMsg);
        toast({
          title: 'Error',
          description: errorMsg,
          variant: 'destructive',
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast, normalizedExtraction],
  );

  /**
   * Clear all extracted data
   */
  const clearData = useCallback(() => {
    setExtractedData(null);
    setNormalizedExtraction(null);
    setTopics([]);
    setAssessmentInfo(null);
    setResourcesInfo(null);
    setError(null);
    setExtractionStatus('idle');
    setRetryCount(0);
    setRetrying(false);
    setLastUpdatedAt(null);
  }, []);

  return {
    extractedData,
    normalizedExtraction,
    selectionData,
    topics,
    assessmentInfo,
    resourcesInfo,
    extractionStatus,
    extractionState,
    retryCount,
    retrying,
    requestExtraction,
    retryExtraction,
    loading,
    error,
    extractFullHandoutInfo,
    getTopics,
    getAssessmentInfo,
    getResources,
    clearData,
  };
};
