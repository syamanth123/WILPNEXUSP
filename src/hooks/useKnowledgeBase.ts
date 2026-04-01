import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api, toSafeRecord, toSafeString } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';

export type KnowledgeBaseSection = 'HANDOUT' | 'RESOURCE';
export type KnowledgeBaseResourceType =
  | 'HANDOUT'
  | 'RESOURCE'
  | 'VIDEO'
  | 'VIDEO_TRANSCRIPT'
  | 'PPT'
  | 'TRANSCRIPT'
  | 'NOTES'
  | 'OTHER';

export type ProcessingStatus = 'pending' | 'processing' | 'indexed' | 'failed';
export type LegacyProcessingStatus = ProcessingStatus | 'processed';
export type KnowledgeBaseCategory =
  | 'all'
  | 'handouts'
  | 'transcripts'
  | 'video-transcripts'
  | 'failed'
  | 'indexed';

export interface UploadKnowledgeBaseOptions {
  contentSection?: KnowledgeBaseSection;
  resourceType?: KnowledgeBaseResourceType;
  chapterId?: string;
  topicId?: string;
  subtopicId?: string;
  linkedModuleIds?: string[];
  linkedTopicIds?: string[];
}

export interface SectionProcessingSummary {
  HANDOUT: SectionProcessingCounts;
  RESOURCE: SectionProcessingCounts;
}

export interface SectionProcessingCounts {
  pending: number;
  processing: number;
  indexed: number;
  failed: number;
  total: number;
}

export interface KnowledgeBaseItemDetails {
  id: string;
  title: string;
  fileName?: string;
  fileType?: string;
  workspace?: string;
  isPrimaryHandout?: boolean;
  extractionStatus?: string;
  extractionApprovedBy?: string | null;
  extractionApprovedAt?: string | null;
  extractionRequestedAt?: string | null;
  extractionNotes?: string | null;
  chapters?: any;
  summary?: string | null;
  uploadedBy?: string;
  createdAt?: string;
  parsedContent?: string | null;
  processingStatus?: ProcessingStatus;
  processingError?: string | null;
  ingestionAttempts?: number | null;
  ingestionLastStartedAt?: string | null;
  ingestionLastCompletedAt?: string | null;
  ingestionLastError?: string | null;
}

export interface KnowledgeBaseItemPreview {
  id: string;
  transcript: string | null;
  parsedContent: string | null;
  summary: string | null;
  fileName?: string;
  fileType?: string;
  title?: string;
}

export interface UploadStatus {
  isUploading: boolean;
  lastUploadedItemId: string | null;
  lastUploadedAt: string | null;
  error: string | null;
}

export interface IngestionStatus {
  hasActiveIngestion: boolean;
  counts: SectionProcessingCounts;
  retryingIds: string[];
  lastRefreshAt: string | null;
}

const statusNum = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toNullableString = (value: unknown): string | null => {
  const normalized = String(value ?? '').trim();
  return normalized.length > 0 ? normalized : null;
};

const toNumberOr = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toNullableNumber = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseJsonLike = <T>(value: unknown): T | null => {
  if (value == null) return null;
  if (typeof value === 'object') return value as T;
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const toStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  }

  const parsed = parseJsonLike<unknown>(value);
  if (Array.isArray(parsed)) {
    return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
  }

  return [];
};

const toResourceType = (value: unknown): KnowledgeBaseResourceType => {
  const normalized = String(value ?? '').trim().toUpperCase();

  if (
    normalized === 'HANDOUT'
    || normalized === 'RESOURCE'
    || normalized === 'VIDEO'
    || normalized === 'VIDEO_TRANSCRIPT'
    || normalized === 'PPT'
    || normalized === 'TRANSCRIPT'
    || normalized === 'NOTES'
    || normalized === 'OTHER'
  ) {
    return normalized;
  }

  return 'RESOURCE';
};

const toSection = (value: unknown): KnowledgeBaseSection => {
  const normalized = String(value ?? '').trim().toUpperCase();
  return normalized === 'HANDOUT' ? 'HANDOUT' : 'RESOURCE';
};

const toParseStatus = (value: unknown): KnowledgeBaseItem['parse_status'] => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (
    normalized === 'pending'
    || normalized === 'parsing'
    || normalized === 'processing'
    || normalized === 'completed'
    || normalized === 'cached'
    || normalized === 'failed'
  ) {
    return normalized;
  }
  return 'pending';
};

const normalizeSummaryCounts = (counts: any): SectionProcessingCounts => {
  const indexed = statusNum(counts?.indexed ?? counts?.processed);
  return {
    pending: statusNum(counts?.pending),
    processing: statusNum(counts?.processing),
    indexed,
    failed: statusNum(counts?.failed),
    total: statusNum(counts?.total),
  };
};

export const normalizeProcessingStatus = (
  status?: LegacyProcessingStatus,
  parseStatus?: KnowledgeBaseItem['parse_status'],
): ProcessingStatus => {
  if (status === 'indexed' || status === 'pending' || status === 'processing' || status === 'failed') {
    return status;
  }

  if (status === 'processed') {
    return 'indexed';
  }

  if (parseStatus === 'parsing' || parseStatus === 'processing') return 'processing';
  if (parseStatus === 'completed' || parseStatus === 'cached') return 'indexed';
  if (parseStatus === 'failed') return 'failed';
  return 'pending';
};

export interface KnowledgeBaseItem {
  id: string;
  title: string;
  description: string | null;
  file_type: string;
  file_url: string;
  file_name: string;
  file_size: number;
  workspace: string; // Subject
  uploaded_by: string;
  created_at: string;
  
  // Processing & Status
  transcript?: string | null;
  parsed_content?: string | null;
  chapters?: string | null; // JSON string of chapters
  summary?: string | null;
  
  // Status fields matching backend
  parse_status?: 'pending' | 'parsing' | 'processing' | 'completed' | 'cached' | 'failed';
  processing_status?: LegacyProcessingStatus;
  processing_error?: string | null;
  ingestion_attempts?: number | null;
  ingestion_last_started_at?: string | null;
  ingestion_last_completed_at?: string | null;
  ingestion_last_error?: string | null;

  // Phase 1 classification fields
  content_section?: KnowledgeBaseSection;
  resource_type?: KnowledgeBaseResourceType;
  chapter_id?: string | null;
  topic_id?: string | null;
  subtopic_id?: string | null;
  linked_module_ids?: string[];
  linked_topic_ids?: string[];
  
  // Handout specific
  syllabus_modules?: any | null;
  chapters_structure?: any | null;
  is_primary_handout?: boolean;
}

const getRecord = (value: unknown): Record<string, unknown> => toSafeRecord(value);

const unwrapListPayload = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  const record = getRecord(value);

  if (Array.isArray(record.items)) return record.items;
  if (Array.isArray(record.rows)) return record.rows;
  if (Array.isArray(record.files)) return record.files;
  if (Array.isArray(record.data)) return record.data;

  return [];
};

const normalizeKnowledgeBaseItem = (raw: unknown): KnowledgeBaseItem | null => {
  const row = getRecord(raw);
  const id = toSafeString(row.id);
  if (!id) return null;

  const title = toSafeString(row.title || row.file_name, 'Untitled');
  const fileName = toSafeString(row.file_name || row.fileName, 'unknown-file');
  const fileType = toSafeString(row.file_type || row.fileType, 'resource');
  const workspace = toSafeString(row.workspace, 'mathematics').toLowerCase();
  const parseStatus = toParseStatus(row.parse_status);
  const processingStatus = normalizeProcessingStatus(row.processing_status as LegacyProcessingStatus | undefined, parseStatus);

  const contentSection = toSection(row.content_section || row.section);
  const resourceType = toResourceType(row.resource_type || row.file_type || row.resourceType);

  return {
    id,
    title,
    description: toNullableString(row.description),
    file_type: fileType,
    file_url: toSafeString(row.file_url || row.fileUrl),
    file_name: fileName,
    file_size: toNumberOr(row.file_size, 0),
    workspace,
    uploaded_by: toSafeString(row.uploaded_by || row.uploadedBy, 'Unknown'),
    created_at: toSafeString(row.created_at || row.createdAt, new Date().toISOString()),
    transcript: toNullableString(row.transcript),
    parsed_content: toNullableString(row.parsed_content),
    chapters: toNullableString(row.chapters),
    summary: toNullableString(row.summary),
    parse_status: parseStatus,
    processing_status: processingStatus,
    processing_error: toNullableString(row.processing_error),
    ingestion_attempts: toNullableNumber(row.ingestion_attempts),
    ingestion_last_started_at: toNullableString(row.ingestion_last_started_at),
    ingestion_last_completed_at: toNullableString(row.ingestion_last_completed_at),
    ingestion_last_error: toNullableString(row.ingestion_last_error),
    content_section: contentSection,
    resource_type: resourceType,
    chapter_id: toNullableString(row.chapter_id),
    topic_id: toNullableString(row.topic_id),
    subtopic_id: toNullableString(row.subtopic_id),
    linked_module_ids: toStringArray(row.linked_module_ids),
    linked_topic_ids: toStringArray(row.linked_topic_ids),
    syllabus_modules: parseJsonLike<unknown>(row.syllabus_modules),
    chapters_structure: parseJsonLike<unknown>(row.chapters_structure),
    is_primary_handout: Boolean(row.is_primary_handout),
  };
};

const matchesCategory = (
  item: KnowledgeBaseItem,
  category: KnowledgeBaseCategory,
  resolveSection: (item: KnowledgeBaseItem) => KnowledgeBaseSection,
): boolean => {
  if (category === 'all') return true;

  const status = normalizeProcessingStatus(item.processing_status, item.parse_status);
  const resourceType = String(item.resource_type || '').toUpperCase();
  const fileHint = `${item.file_name} ${item.title}`.toLowerCase();
  const section = resolveSection(item);

  if (category === 'handouts') {
    return section === 'HANDOUT' || resourceType === 'HANDOUT';
  }

  if (category === 'transcripts') {
    return (
      resourceType === 'TRANSCRIPT'
      || resourceType === 'VIDEO_TRANSCRIPT'
      || fileHint.includes('transcript')
      || fileHint.endsWith('.srt')
      || fileHint.endsWith('.vtt')
    );
  }

  if (category === 'video-transcripts') {
    return (
      resourceType === 'VIDEO_TRANSCRIPT'
      || /video\s*transcript|lecture\s*transcript/.test(fileHint)
    );
  }

  if (category === 'failed') {
    return status === 'failed';
  }

  if (category === 'indexed') {
    return status === 'indexed';
  }

  return true;
};

const makeQueryString = (workspace?: string | null, section?: KnowledgeBaseSection) => {
  const params = new URLSearchParams();
  const normalizedWorkspace = String(workspace || '').trim();
  if (normalizedWorkspace) {
    params.set('workspace', normalizedWorkspace);
  }
  if (section) {
    params.set('section', section);
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
};

export const useKnowledgeBase = (workspace: string | null) => {
  const { toast } = useToast();
  const [items, setItems] = useState<KnowledgeBaseItem[]>([]);
  const [summary, setSummary] = useState<SectionProcessingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>({
    isUploading: false,
    lastUploadedItemId: null,
    lastUploadedAt: null,
    error: null,
  });
  const [retryingIds, setRetryingIds] = useState<string[]>([]);
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<KnowledgeBaseCategory>('all');
  const requestIdRef = useRef(0);

  const resolveSection = useCallback((item: KnowledgeBaseItem): KnowledgeBaseSection => {
    if (
      item.content_section === 'HANDOUT'
      || item.resource_type === 'HANDOUT'
      || String(item.file_type || '').toLowerCase() === 'handout'
    ) {
      return 'HANDOUT';
    }
    return 'RESOURCE';
  }, []);

  const fetchItems = useCallback(async (opts?: { silent?: boolean; category?: KnowledgeBaseCategory }) => {
    const silent = Boolean(opts?.silent);
    const category = opts?.category || 'all';
    const requestId = ++requestIdRef.current;

    if (!silent) {
      setLoading(true);
    }

    try {
      const sectionQuery = category === 'handouts' ? 'HANDOUT' : undefined;
      const qs = makeQueryString(workspace, sectionQuery);
      const [listRaw, summaryRaw] = await Promise.all([
        api<unknown>(`/knowledge-base${qs}`),
        api<unknown>(`/knowledge-base/section-summary${makeQueryString(workspace)}`),
      ]);

      const rows = unwrapListPayload(listRaw);
      const normalizedItems = rows
        .map(normalizeKnowledgeBaseItem)
        .filter((item): item is KnowledgeBaseItem => Boolean(item));

      const filteredByCategory = normalizedItems.filter((item) =>
        matchesCategory(item, category, resolveSection),
      );

      if (requestId === requestIdRef.current) {
        setItems(filteredByCategory);
        setError(null);
        setLastRefreshAt(new Date().toISOString());
      }

      const summaryData = toSafeRecord(summaryRaw);
      if (requestId === requestIdRef.current) {
        if (Object.keys(summaryData).length > 0) {
          setSummary({
            HANDOUT: normalizeSummaryCounts(summaryData.HANDOUT),
            RESOURCE: normalizeSummaryCounts(summaryData.RESOURCE),
          });
        } else {
          setSummary(null);
        }
      }
    } catch (err: unknown) {
      const message = toSafeString((err as { message?: string })?.message, 'Could not load knowledge base items.');

      if (requestId === requestIdRef.current) {
        setError(message);
        setItems([]);
        setSummary(null);
      }

      if (!silent) {
        toast({
          title: 'Error fetching data',
          description: message,
          variant: 'destructive',
        });
      }
    } finally {
      if (!silent && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [workspace, toast, resolveSection]);

  useEffect(() => {
    void fetchItems({ category: selectedCategory });
  }, [fetchItems, selectedCategory]);

  const hasActiveIngestion = useMemo(
    () =>
      items.some((item) => {
        const status = normalizeProcessingStatus(item.processing_status, item.parse_status);
        return status === 'pending' || status === 'processing';
      }),
    [items],
  );

  useEffect(() => {
    if (!hasActiveIngestion) return;

    const interval = window.setInterval(() => {
      void fetchItems({ silent: true, category: selectedCategory });
    }, 8000);

    return () => window.clearInterval(interval);
  }, [hasActiveIngestion, fetchItems, selectedCategory]);

  const uploadFile = async (
    file: File,
    title: string,
    targetWorkspace: string,
    uploadedBy: string,
    options: UploadKnowledgeBaseOptions = {},
  ) => {
    setUploadStatus((prev) => ({
      ...prev,
      isUploading: true,
      error: null,
    }));

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('workspace', targetWorkspace || workspace || 'mathematics');
      formData.append('uploaded_by', uploadedBy);
      if (options.contentSection) formData.append('content_section', options.contentSection);
      if (options.resourceType) formData.append('resource_type', options.resourceType);
      if (options.chapterId) formData.append('chapter_id', options.chapterId);
      if (options.topicId) formData.append('topic_id', options.topicId);
      if (options.subtopicId) formData.append('subtopic_id', options.subtopicId);
      if (options.linkedModuleIds?.length) {
        formData.append('linked_module_ids', JSON.stringify(options.linkedModuleIds));
      }
      if (options.linkedTopicIds?.length) {
        formData.append('linked_topic_ids', JSON.stringify(options.linkedTopicIds));
      }

      const created = await api<unknown>('/knowledge-base/upload', {
        method: 'POST',
        body: formData,
      });

      const normalized = normalizeKnowledgeBaseItem(created);
      const uploadedId = normalized?.id || null;

      setUploadStatus({
        isUploading: false,
        error: null,
        lastUploadedItemId: uploadedId,
        lastUploadedAt: new Date().toISOString(),
      });

      toast({
        title: 'Upload successful',
        description: `"${title}" has been uploaded and queued for processing.`,
      });

      await fetchItems({ category: selectedCategory });
      return true;
    } catch (err: unknown) {
      const message = toSafeString((err as { message?: string })?.message, 'Server rejected the file.');

      setUploadStatus((prev) => ({
        ...prev,
        isUploading: false,
        error: message,
      }));

      toast({
        title: 'Upload failed',
        description: message,
        variant: 'destructive',
      });
      return false;
    }
  };

  const deleteItem = async (id: string) => {
    try {
      await api(`/knowledge-base/${id}`, { method: 'DELETE' });
      toast({ title: 'Item deleted', description: 'File removed from knowledge base.' });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err: unknown) {
      toast({
        title: 'Delete failed',
        description: toSafeString((err as { message?: string })?.message, 'Could not delete item.'),
        variant: 'destructive',
      });
    }
  };

  const retryIngestion = async (id: string) => {
    setRetryingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

    try {
      await api(`/knowledge-base/${id}/retry-ingestion`, { method: 'POST' });
      toast({
        title: 'Retry started',
        description: 'Ingestion retry started and status has been reset to processing.',
      });
      await fetchItems({ category: selectedCategory });
      return true;
    } catch (err: unknown) {
      toast({
        title: 'Retry failed',
        description: toSafeString((err as { message?: string })?.message, 'Could not retry ingestion for this file.'),
        variant: 'destructive',
      });
      return false;
    } finally {
      setRetryingIds((prev) => prev.filter((entry) => entry !== id));
    }
  };

  const getItemDetails = async (id: string): Promise<KnowledgeBaseItemDetails | null> => {
    try {
      const [detailResult, itemResult] = await Promise.allSettled([
        api<unknown>(`/knowledge-base/${id}/extraction-details`),
        api<unknown>(`/knowledge-base/${id}`),
      ]);

      const detailPayload =
        detailResult.status === 'fulfilled'
          ? toSafeRecord(toSafeRecord(detailResult.value).item)
          : {};
      const itemPayload =
        itemResult.status === 'fulfilled'
          ? toSafeRecord(itemResult.value)
          : {};

      if (Object.keys(detailPayload).length === 0 && Object.keys(itemPayload).length === 0) {
        return null;
      }

      const ingestionAttempts = Number(itemPayload.ingestion_attempts);

      return {
        id,
        title: toSafeString(detailPayload.title || itemPayload.title, 'Untitled'),
        fileName: toSafeString(detailPayload.fileName || itemPayload.file_name) || undefined,
        fileType: toSafeString(detailPayload.fileType || itemPayload.file_type) || undefined,
        workspace: toSafeString(detailPayload.workspace || itemPayload.workspace) || undefined,
        isPrimaryHandout: Boolean(detailPayload.isPrimaryHandout || itemPayload.is_primary_handout),
        extractionStatus: toSafeString(detailPayload.extractionStatus) || undefined,
        extractionApprovedBy: toNullableString(detailPayload.extractionApprovedBy),
        extractionApprovedAt: toNullableString(detailPayload.extractionApprovedAt),
        extractionRequestedAt: toNullableString(detailPayload.extractionRequestedAt),
        extractionNotes: toNullableString(detailPayload.extractionNotes),
        chapters: detailPayload.chapters || itemPayload.chapters_structure || null,
        summary: toNullableString(detailPayload.summary || itemPayload.summary),
        uploadedBy: toSafeString(detailPayload.uploadedBy || itemPayload.uploaded_by) || undefined,
        createdAt: toSafeString(detailPayload.createdAt || itemPayload.created_at) || undefined,
        parsedContent: toNullableString(itemPayload.parsed_content),
        processingStatus: normalizeProcessingStatus(
          itemPayload.processing_status as LegacyProcessingStatus | undefined,
          itemPayload.parse_status as KnowledgeBaseItem['parse_status'] | undefined,
        ),
        processingError: toNullableString(itemPayload.processing_error),
        ingestionAttempts: Number.isFinite(ingestionAttempts) ? ingestionAttempts : null,
        ingestionLastStartedAt: toNullableString(itemPayload.ingestion_last_started_at),
        ingestionLastCompletedAt: toNullableString(itemPayload.ingestion_last_completed_at),
        ingestionLastError: toNullableString(itemPayload.ingestion_last_error),
      };
    } catch {
      return null;
    }
  };

  const getItemPreview = async (id: string): Promise<KnowledgeBaseItemPreview | null> => {
    try {
      const [previewResult, itemResult, transcriptResult] = await Promise.allSettled([
        api<unknown>(`/knowledge-base/${id}/preview`),
        api<unknown>(`/knowledge-base/${id}`),
        api<unknown>(`/knowledge-base/${id}/transcript`),
      ]);

      const previewPayload = previewResult.status === 'fulfilled' ? getRecord(previewResult.value) : {};
      const itemPayload = itemResult.status === 'fulfilled' ? getRecord(itemResult.value) : {};
      const transcriptPayload = transcriptResult.status === 'fulfilled' ? getRecord(transcriptResult.value) : {};

      if (
        Object.keys(previewPayload).length === 0
        && Object.keys(itemPayload).length === 0
        && Object.keys(transcriptPayload).length === 0
      ) {
        return null;
      }

      return {
        id,
        title: toSafeString(previewPayload.title || itemPayload.title) || undefined,
        fileName: toSafeString(previewPayload.file_name || itemPayload.file_name) || undefined,
        fileType: toSafeString(previewPayload.file_type || itemPayload.file_type) || undefined,
        transcript: toNullableString(
          previewPayload.transcript || transcriptPayload.transcript || itemPayload.transcript,
        ),
        parsedContent: toNullableString(previewPayload.parsed_content || itemPayload.parsed_content),
        summary: toNullableString(previewPayload.summary || itemPayload.summary),
      };
    } catch {
      try {
        const fallback = await api<unknown>(`/knowledge-base/${id}`);
        const payload = getRecord(fallback);
        if (Object.keys(payload).length === 0) return null;

        return {
          id,
          title: toSafeString(payload.title) || undefined,
          fileName: toSafeString(payload.file_name) || undefined,
          fileType: toSafeString(payload.file_type) || undefined,
          transcript: toNullableString(payload.transcript),
          parsedContent: toNullableString(payload.parsed_content),
          summary: toNullableString(payload.summary),
        };
      } catch {
        return null;
      }
    }
  };

  const getItemsBySection = useCallback(
    (section: KnowledgeBaseSection) => items.filter((item) => resolveSection(item) === section),
    [items, resolveSection],
  );

  const getItemsByResourceType = useCallback(
    (resourceType: KnowledgeBaseResourceType) =>
      items.filter((item) => String(item.resource_type || '').toUpperCase() === resourceType),
    [items],
  );

  const getItemsByCategory = useCallback(
    (category: KnowledgeBaseCategory) => items.filter((item) => matchesCategory(item, category, resolveSection)),
    [items, resolveSection],
  );

  const fetchByCategory = useCallback(
    async (category: KnowledgeBaseCategory, opts?: { silent?: boolean }) => {
      setSelectedCategory(category);
      await fetchItems({ silent: opts?.silent, category });
    },
    [fetchItems],
  );

  const ingestionStatus: IngestionStatus = useMemo(() => {
    const counts = items.reduce<SectionProcessingCounts>(
      (acc, item) => {
        const status = normalizeProcessingStatus(item.processing_status, item.parse_status);
        acc[status] += 1;
        acc.total += 1;
        return acc;
      },
      { pending: 0, processing: 0, indexed: 0, failed: 0, total: 0 },
    );

    return {
      counts,
      hasActiveIngestion: counts.pending > 0 || counts.processing > 0,
      retryingIds,
      lastRefreshAt,
    };
  }, [items, retryingIds, lastRefreshAt]);

  return {
    items,
    summary,
    loading,
    error,
    uploadStatus,
    ingestionStatus,
    category: selectedCategory,
    uploadFile,
    deleteItem,
    retryIngestion,
    getItemDetails,
    getItemPreview,
    refetch: () => fetchItems({ category: selectedCategory }),
    fetchByCategory,
    setCategory: setSelectedCategory,
    getItemsByCategory,
    getItemsBySection,
    getItemsByResourceType,
    resolveSection,
  };
};
