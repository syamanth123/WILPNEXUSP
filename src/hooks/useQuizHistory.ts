import { useState, useEffect, useCallback } from 'react';
import { api, toSafeArray, toSafeRecord } from '@/lib/api';

export interface QuizFeedback {
  id: string;
  quiz_result_id: string;
  faculty_name: string;
  feedback_text: string;
  resources: string;
  flag: string;
  created_at: string;
  updated_at: string;
}

export interface QuizResult {
  id: string;
  student_name: string;
  workspace: string;
  score: number;
  total_questions: number;
  percentage: number;
  recommendation_level: string;
  created_at: string;
  feedback?: QuizFeedback[] | null;
}

export const useQuizHistory = (
  studentName: string,
  options?: { autoFetch?: boolean },
) => {
  const autoFetch = options?.autoFetch ?? true;
  const [results, setResults] = useState<QuizResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchResults = useCallback(async () => {
    if (!studentName) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api<unknown>(
        `/quiz-results?student_name=${encodeURIComponent(studentName)}`,
      );

      const root = toSafeRecord(data);
      const list = toSafeArray<QuizResult>(data).length > 0
        ? toSafeArray<QuizResult>(data)
        : toSafeArray<QuizResult>(root.items).length > 0
          ? toSafeArray<QuizResult>(root.items)
          : toSafeArray<QuizResult>(root.data);
      setResults(list);
    } catch (err: any) {
      console.error('Error fetching quiz results');
      setResults([]);
      setError(String(err?.message || 'Unable to load quiz history'));
    }
    setLoading(false);
  }, [studentName]);

  useEffect(() => {
    if (!autoFetch) {
      setLoading(false);
      setError(null);
      return;
    }
    fetchResults();
  }, [autoFetch, fetchResults]);

  const saveResult = async (result: Omit<QuizResult, 'id' | 'created_at'>) => {
    const created = await api<QuizResult>('/quiz-results', {
      method: 'POST',
      body: JSON.stringify(result),
    });
    // Re-fetch to include newly saved result
    await fetchResults();
    return created;
  };

  return { results, loading, error, saveResult, refetch: fetchResults };
};
