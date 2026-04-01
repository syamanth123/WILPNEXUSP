// src/hooks/useStudyGroups.ts
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';

export type StudyGroup = {
  id: string;
  name: string;
  description: string;
  subject: string;
  workspace: string;
  topics: string[];
  max_members: number;
  is_public: boolean;
  created_by: string;
  created_by_role?: 'student' | 'faculty' | string;
  visibility_scope?: 'student_exclusive' | 'faculty_created' | string;
  created_at: string;
  member_count: number;
  is_joined?: boolean;
  can_join?: boolean;
  members?: GroupMember[];
  my_role?: string;
  recent_messages?: GroupMessage[];
};

export type GroupMember = {
  email: string;
  name: string;
  role: string;
  joined_at?: string;
};

export type GroupMessage = {
  id: string;
  group_id: string;
  sender_email: string;
  sender_name: string;
  content: string;
  created_at: string;
};

export function useStudyGroups(workspace?: string) {
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [myGroups, setMyGroups] = useState<StudyGroup[]>([]);
  const [createdGroups, setCreatedGroups] = useState<StudyGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const qs = workspace ? `?workspace=${encodeURIComponent(workspace)}` : '';
      const [allGroups, userGroups, mineCreated] = await Promise.all([
        api<StudyGroup[]>(`/study-groups${qs}`),
        api<StudyGroup[]>('/study-groups/me').catch(() => []),
        api<StudyGroup[]>(`/study-groups/created/me${qs}`).catch(() => []),
      ]);
      setGroups(allGroups);
      setMyGroups(userGroups);
      setCreatedGroups(mineCreated);
    } catch (err) {
      console.error('Failed to fetch study groups:', err);
    } finally {
      setLoading(false);
    }
  }, [workspace]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const createGroup = async (data: {
    name: string;
    description?: string;
    subject?: string;
    workspace?: string;
    topics?: string[];
  }) => {
    const group = await api<StudyGroup>('/study-groups', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    await fetchGroups();
    return group;
  };

  const joinGroup = async (groupId: string) => {
    await api(`/study-groups/${groupId}/join`, { method: 'POST' });
    await fetchGroups();
  };

  const leaveGroup = async (groupId: string) => {
    await api(`/study-groups/${groupId}/leave`, { method: 'DELETE' });
    await fetchGroups();
  };

  const sendMessage = async (groupId: string, content: string) => {
    return api<GroupMessage>(`/study-groups/${groupId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  };

  const getGroupDetail = async (groupId: string) => {
    return api<StudyGroup>(`/study-groups/${groupId}`);
  };

  return {
    groups,
    myGroups,
    createdGroups,
    loading,
    refresh: fetchGroups,
    createGroup,
    joinGroup,
    leaveGroup,
    sendMessage,
    getGroupDetail,
  };
}
