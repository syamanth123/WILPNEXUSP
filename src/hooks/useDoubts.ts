import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Doubt {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string;
  category: string;
  student_name: string;
  student_avatar: string;
  student_job_title: string | null;
  student_industry: string | null;
  semester: string | null;
  status: string;
  response_count: number;
  image_url: string | null;
  is_anonymous: boolean;
  collaborative_answer_content: string | null;
  collaborative_answer_updated_by: string | null;
  collaborative_answer_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

// Helper to convert DB doubt to legacy format for compatibility
export const toMockDoubtFormat = (doubt: Doubt) => ({
  id: doubt.id,
  title: doubt.title,
  description: doubt.description,
  subject: doubt.subject,
  topic: doubt.topic,
  category: doubt.category as 'Concept' | 'Assignment' | 'Exam',
  studentName: doubt.is_anonymous ? 'Anonymous' : doubt.student_name,
  studentAvatar: doubt.is_anonymous ? 'AN' : doubt.student_avatar,
  studentJobTitle: doubt.student_job_title || '',
  studentIndustry: doubt.student_industry || '',
  semester: doubt.semester || undefined,
  timestamp: getRelativeTime(doubt.created_at),
  status: doubt.status as 'unanswered' | 'answered' | 'resolved',
  responseCount: doubt.response_count,
  imageUrl: doubt.image_url || undefined,
  isAnonymous: doubt.is_anonymous,
  collaborativeAnswer: doubt.collaborative_answer_content ? {
    content: doubt.collaborative_answer_content,
    lastUpdatedBy: doubt.collaborative_answer_updated_by || '',
    lastUpdatedAt: doubt.collaborative_answer_updated_at ? getRelativeTime(doubt.collaborative_answer_updated_at) : '',
  } : undefined,
});

const getRelativeTime = (timestamp: string) => {
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
};

export const useDoubts = () => {
  const [doubts, setDoubts] = useState<Doubt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDoubts = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('doubts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDoubts(data || []);
    } catch (err) {
      console.error('Error fetching doubts:', err);
      setError('Failed to fetch doubts');
    } finally {
      setLoading(false);
    }
  };

  const addDoubt = async (doubt: Omit<Doubt, 'id' | 'created_at' | 'updated_at' | 'response_count'>) => {
    try {
      const { data, error } = await supabase
        .from('doubts')
        .insert(doubt)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (err) {
      console.error('Error adding doubt:', err);
      throw err;
    }
  };

  const updateDoubt = async (id: string, updates: Partial<Doubt>) => {
    try {
      const { data, error } = await supabase
        .from('doubts')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (err) {
      console.error('Error updating doubt:', err);
      throw err;
    }
  };

  useEffect(() => {
    fetchDoubts();

    // Set up realtime subscription
    const channel = supabase
      .channel('doubts-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'doubts' },
        () => {
          fetchDoubts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return {
    doubts,
    loading,
    error,
    addDoubt,
    updateDoubt,
    refetch: fetchDoubts,
    // Helper to get doubts in mock format for compatibility
    getMockFormatDoubts: () => doubts.map(toMockDoubtFormat),
  };
};
