// src/hooks/useGamification.ts
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';

export type Badge = {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  xp_required: number;
  earned_at?: string;
};

export type XPEvent = {
  id: string;
  user_email: string;
  action: string;
  xp_earned: number;
  metadata: Record<string, any>;
  created_at: string;
};

export type XPProfile = {
  user_email: string;
  total_xp: number;
  level: number;
  streak_days: number;
  last_active: string;
  badges: Badge[];
  recent_xp: XPEvent[];
  next_level_xp: number;
  xp_progress: number;
};

export type LeaderboardEntry = {
  rank: number;
  user_email: string;
  user_name: string;
  user_avatar: string | null;
  user_role: string;
  total_xp: number;
  level: number;
  streak_days: number;
};

export function useGamification() {
  const [profile, setProfile] = useState<XPProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const data = await api<XPProfile>('/gamification/me');
      setProfile(data);
    } catch (err) {
      console.error('Failed to fetch XP profile:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const awardXP = async (action: string, metadata?: Record<string, any>) => {
    const result = await api<{ xp_earned: number; action: string }>('/gamification/award', {
      method: 'POST',
      body: JSON.stringify({ action, metadata }),
    });
    await fetchProfile();
    return result;
  };

  return { profile, loading, refresh: fetchProfile, awardXP };
}

export function useLeaderboard(limit = 20) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const data = await api<LeaderboardEntry[]>(`/gamification/leaderboard?limit=${limit}`);
      setEntries(data);
    } catch (err) {
      console.error('Failed to fetch leaderboard:', err);
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  return { entries, loading, refresh: fetchLeaderboard };
}

export function useAllBadges() {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<Badge[]>('/gamification/badges')
      .then(setBadges)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return { badges, loading };
}
