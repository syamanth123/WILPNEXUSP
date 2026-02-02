import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Response {
  id: string;
  doubt_id: string;
  content: string;
  responder_name: string;
  responder_job_title: string | null;
  responder_industry: string | null;
  responder_type: string;
  responder_avatar: string;
  likes: number;
  is_liked: boolean;
  is_resolved: boolean;
  helpful_count: number;
  is_helpful_clicked: boolean;
  is_faculty_verified: boolean;
  created_at: string;
}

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

// Helper to convert DB response to legacy format for compatibility
export const toMockResponseFormat = (response: Response) => ({
  id: response.id,
  doubtId: response.doubt_id,
  content: response.content,
  responderName: response.responder_name,
  responderJobTitle: response.responder_job_title || '',
  responderIndustry: response.responder_industry || '',
  responderType: response.responder_type,
  responderAvatar: response.responder_avatar,
  timestamp: getRelativeTime(response.created_at),
  likes: response.likes,
  isLiked: response.is_liked,
  isResolved: response.is_resolved,
  helpfulCount: response.helpful_count,
  isHelpfulClicked: response.is_helpful_clicked,
  isFacultyVerified: response.is_faculty_verified,
});

export const useResponses = (doubtId?: string) => {
  const [responses, setResponses] = useState<Response[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchResponses = async () => {
    try {
      setLoading(true);
      let query = supabase
        .from('responses')
        .select('*')
        .order('created_at', { ascending: true });

      if (doubtId) {
        query = query.eq('doubt_id', doubtId);
      }

      const { data, error } = await query;

      if (error) throw error;
      setResponses(data || []);
    } catch (err) {
      console.error('Error fetching responses:', err);
      setError('Failed to fetch responses');
    } finally {
      setLoading(false);
    }
  };

  const addResponse = async (response: Omit<Response, 'id' | 'created_at' | 'likes' | 'is_liked' | 'is_resolved' | 'helpful_count' | 'is_helpful_clicked' | 'is_faculty_verified'>) => {
    try {
      const { data, error } = await supabase
        .from('responses')
        .insert(response)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (err) {
      console.error('Error adding response:', err);
      throw err;
    }
  };

  const updateResponse = async (id: string, updates: Partial<Response>) => {
    try {
      const { data, error } = await supabase
        .from('responses')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (err) {
      console.error('Error updating response:', err);
      throw err;
    }
  };

  const toggleLike = async (id: string, currentLikes: number, isLiked: boolean) => {
    const newLikes = isLiked ? currentLikes - 1 : currentLikes + 1;
    return updateResponse(id, { likes: newLikes, is_liked: !isLiked });
  };

  const toggleHelpful = async (id: string, currentCount: number, isClicked: boolean) => {
    const newCount = isClicked ? currentCount - 1 : currentCount + 1;
    return updateResponse(id, { helpful_count: newCount, is_helpful_clicked: !isClicked });
  };

  const verifyResponse = async (id: string) => {
    return updateResponse(id, { is_faculty_verified: true });
  };

  useEffect(() => {
    fetchResponses();

    // Set up realtime subscription
    const channel = supabase
      .channel(`responses-changes-${doubtId || 'all'}`)
      .on(
        'postgres_changes',
        { 
          event: '*', 
          schema: 'public', 
          table: 'responses',
          ...(doubtId ? { filter: `doubt_id=eq.${doubtId}` } : {})
        },
        () => {
          fetchResponses();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [doubtId]);

  return {
    responses,
    loading,
    error,
    addResponse,
    updateResponse,
    toggleLike,
    toggleHelpful,
    verifyResponse,
    refetch: fetchResponses,
    // Helper to get responses in mock format for compatibility
    getMockFormatResponses: () => responses.map(toMockResponseFormat),
  };
};
