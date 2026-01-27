import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface FacultyActivity {
  id: string;
  faculty_id: string;
  action_type: string;
  doubt_title: string;
  doubt_id: string | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  answered: 'Answered',
  verified: 'Verified answer on',
  marked_faq: 'Marked as FAQ',
  resolved: 'Resolved',
  requested_info: 'Requested more info on',
  assigned: 'Assigned',
};

export const useFacultyActivities = () => {
  const [activities, setActivities] = useState<FacultyActivity[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchActivities = async () => {
    try {
      const { data, error } = await supabase
        .from('faculty_activities')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      setActivities(data || []);
    } catch (error) {
      console.error('Error fetching faculty activities:', error);
    } finally {
      setLoading(false);
    }
  };

  const addActivity = async (actionType: string, doubtTitle: string, doubtId?: string) => {
    try {
      const { error } = await supabase.from('faculty_activities').insert({
        faculty_id: '00000000-0000-0000-0000-000000000001', // Mock faculty ID
        action_type: actionType,
        doubt_title: doubtTitle,
        doubt_id: doubtId || null,
      });

      if (error) throw error;
      await fetchActivities();
    } catch (error) {
      console.error('Error adding activity:', error);
    }
  };

  const getActionLabel = (actionType: string) => {
    return ACTION_LABELS[actionType] || actionType;
  };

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

  useEffect(() => {
    fetchActivities();
  }, []);

  return {
    activities,
    loading,
    addActivity,
    getActionLabel,
    getRelativeTime,
    refetch: fetchActivities,
  };
};
