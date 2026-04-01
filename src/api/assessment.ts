import { api, toSafeArray, toSafeRecord, toSafeString } from '@/lib/api';
import { 
  AssessmentSubject,
  AssessmentFile,
  AssessmentConfig,
  AssessmentResponse,
  CompleteAssessmentAttemptPayload,
  CreateFacultyAssessmentPayload,
  FacultyAssessment,
  FacultyAssessmentStatus,
  GenerateFacultyAiQuizDraftPayload,
  GenerateFacultyAiQuizDraftResponse,
  PublishedFacultyAssessment,
  PublishedFacultyAssessmentFilters,
  UpdateFacultyAssessmentPayload,
} from '@/types/assessment';

const BASE_URL = '/assessment';

async function requestArray<T>(path: string, logLabel: string): Promise<T[]> {
  try {
    const res = await api<unknown>(path);
    return toSafeArray<T>(res);
  } catch (err) {
    console.error(logLabel, err);
    return [];
  }
}

/**
 * 1. Fetch available Subjects (Workspaces) with processed files
 */
export async function getSubjects(): Promise<AssessmentSubject[]> {
  return requestArray<AssessmentSubject>(`${BASE_URL}/subjects`, 'Failed to fetch subjects');
}

/**
 * 2. Fetch Chapters for a given Subject
 */
export async function getChapters(subject: string): Promise<string[]> {
  if (!subject) return [];
  return requestArray<string>(
    `${BASE_URL}/chapters?subject=${encodeURIComponent(subject)}`,
    'Failed to fetch chapters',
  );
}

/**
 * 3. Fetch Topics for a Chapter (Placeholder for Phase 5 granular extraction)
 */
export async function getTopics(subject: string, chapter: string): Promise<string[]> {
  if (!subject || !chapter) return [];
  const path = `${BASE_URL}/topics?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`;
  return requestArray<string>(path, 'Failed to fetch topics');
}

/**
 * 4. Fetch Source Files for a Subject
 */
export async function getFiles(subject: string): Promise<AssessmentFile[]> {
  if (!subject) return [];
  return requestArray<AssessmentFile>(
    `${BASE_URL}/files?subject=${encodeURIComponent(subject)}`,
    'Failed to fetch files',
  );
}

/**
 * 5. Generate Assessment
 */
export async function generateAssessment(config: AssessmentConfig): Promise<AssessmentResponse> {
  const res = await api<AssessmentResponse>(`${BASE_URL}/generate`, {
    method: 'POST',
    body: JSON.stringify(config),
  });
  return res;
}

export async function completeAssessmentAttempt(
  attemptId: string,
  payload: CompleteAssessmentAttemptPayload,
): Promise<{ success: boolean; attempt: any }> {
  const response = await api<unknown>(
    `${BASE_URL}/attempts/${encodeURIComponent(attemptId)}/complete`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

  const safe = toSafeRecord(response);
  return {
    success: Boolean(safe.success ?? safe.ok ?? true),
    attempt: (safe.attempt ?? safe.data ?? null) as any,
  };
}

export async function generateFacultyAiQuizDraft(
  payload: GenerateFacultyAiQuizDraftPayload,
): Promise<GenerateFacultyAiQuizDraftResponse> {
  return api<GenerateFacultyAiQuizDraftResponse>(`${BASE_URL}/faculty-ai-quiz-draft`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listFacultyAssessments(filters?: {
  subject?: string;
  status?: FacultyAssessmentStatus;
  mineOnly?: boolean;
}): Promise<FacultyAssessment[]> {
  const params = new URLSearchParams();
  if (filters?.subject) params.set('subject', filters.subject);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.mineOnly != null) params.set('mineOnly', String(filters.mineOnly));

  const query = params.toString();
  const path = `${BASE_URL}/faculty-assessments${query ? `?${query}` : ''}`;
  return requestArray<FacultyAssessment>(path, 'Failed to list faculty assessments');
}

export async function listPublishedFacultyAssessments(
  filters?: PublishedFacultyAssessmentFilters,
): Promise<PublishedFacultyAssessment[]> {
  const params = new URLSearchParams();
  if (filters?.subject) params.set('subject', filters.subject);
  if (filters?.difficulty) params.set('difficulty', filters.difficulty);
  if (filters?.module) params.set('module', filters.module);
  if (filters?.topic) params.set('topic', filters.topic);
  if (filters?.subtopic) params.set('subtopic', filters.subtopic);
  if (filters?.q) params.set('q', filters.q);
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);

  const query = params.toString();
  const path = `${BASE_URL}/published-faculty-assessments${query ? `?${query}` : ''}`;
  return requestArray<PublishedFacultyAssessment>(path, 'Failed to list published faculty assessments');
}

export async function createFacultyAssessment(
  payload: CreateFacultyAssessmentPayload,
): Promise<FacultyAssessment> {
  return api<FacultyAssessment>(`${BASE_URL}/faculty-assessments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateFacultyAssessment(
  id: string,
  payload: UpdateFacultyAssessmentPayload,
): Promise<FacultyAssessment> {
  return api<FacultyAssessment>(`${BASE_URL}/faculty-assessments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateFacultyAssessmentStatus(
  id: string,
  status: FacultyAssessmentStatus,
): Promise<FacultyAssessment> {
  return api<FacultyAssessment>(`${BASE_URL}/faculty-assessments/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteFacultyAssessment(id: string): Promise<{ deleted: boolean; id: string }> {
  const response = await api<unknown>(
    `${BASE_URL}/faculty-assessments/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );

  const safe = toSafeRecord(response);
  return {
    deleted: Boolean(safe.deleted ?? safe.ok ?? true),
    id: toSafeString(safe.id, id),
  };
}
