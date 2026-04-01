import { useState, useEffect, useRef } from 'react';
import { api } from '@/lib/api';

export interface Discussion {
  id: string;
  title: string;
  description: string;
  posted_by: string;
  workspace: string;
  type: string;
  topics: string[];
  attachment: string | null;
  file_urls: string | null;
  helpful_count: number;
  reply_count: number;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface DiscussionReply {
  id: string;
  discussion_id: string;
  posted_by: string;
  content: string;
  attachment: string | null;
  file_urls: string | null;
  helpful_count: number;
  created_at: string;
  updated_at: string;
}

export const useDiscussions = (workspace?: 'mathematics' | 'communication' | null) => {
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  const fetchDiscussions = async () => {
    try {
      setLoading(true);
      const qs = workspace ? `?workspace=${workspace}` : '';
      const data = await api<Discussion[]>(`/discussions${qs}`);
      setDiscussions(data || []);
    } catch (err) {
      console.error('Error fetching discussions:', err);
    } finally {
      setLoading(false);
    }
  };

  const addDiscussion = async (discussion: {
    title: string;
    description: string;
    posted_by: string;
    workspace: string;
    type: string;
    topics?: string[];
    attachment?: string;
  }) => {
    const data = await api<Discussion>('/discussions', {
      method: 'POST',
      body: JSON.stringify(discussion),
    });
    await fetchDiscussions();
    return data;
  };

  const addDiscussionWithFiles = async (
    discussion: {
      title: string;
      description: string;
      posted_by: string;
      workspace: string;
      type: string;
    },
    files: File[],
  ) => {
    const formData = new FormData();
    formData.append('title', discussion.title);
    formData.append('description', discussion.description);
    formData.append('posted_by', discussion.posted_by);
    formData.append('workspace', discussion.workspace);
    formData.append('type', discussion.type);
    for (const file of files) {
      formData.append('files', file);
    }
    const data = await api<Discussion>('/discussions/with-files', {
      method: 'POST',
      body: formData,
    });
    await fetchDiscussions();
    return data;
  };

  const toggleHelpful = async (id: string, newCount: number) => {
    await api(`/discussions/${id}/helpful`, {
      method: 'PATCH',
      body: JSON.stringify({ helpful_count: newCount }),
    });
    await fetchDiscussions();
  };

  const togglePin = async (id: string) => {
    await api(`/discussions/${id}/pin`, { method: 'PATCH' });
    await fetchDiscussions();
  };

  const deleteDiscussion = async (id: string) => {
    await api(`/discussions/${id}`, { method: 'DELETE' });
    await fetchDiscussions();
  };

  // ─── Replies ───

  const fetchReplies = async (discussionId: string): Promise<DiscussionReply[]> => {
    try {
      const data = await api<DiscussionReply[]>(`/discussions/${discussionId}/replies`);
      return data || [];
    } catch (err) {
      console.error('Error fetching replies:', err);
      return [];
    }
  };

  const addReply = async (discussionId: string, reply: { posted_by: string; content: string }) => {
    const data = await api<DiscussionReply>(`/discussions/${discussionId}/replies`, {
      method: 'POST',
      body: JSON.stringify(reply),
    });
    await fetchDiscussions();
    return data;
  };

  const addReplyWithFiles = async (
    discussionId: string,
    reply: { posted_by: string; content: string },
    files: File[],
  ) => {
    const formData = new FormData();
    formData.append('posted_by', reply.posted_by);
    formData.append('content', reply.content);
    for (const file of files) {
      formData.append('files', file);
    }
    const data = await api<DiscussionReply>(`/discussions/${discussionId}/replies/with-files`, {
      method: 'POST',
      body: formData,
    });
    await fetchDiscussions();
    return data;
  };

  useEffect(() => {
    fetchDiscussions();
    pollRef.current = setInterval(fetchDiscussions, 10000);
    return () => clearInterval(pollRef.current);
  }, [workspace]);

  return {
    discussions, loading,
    addDiscussion, addDiscussionWithFiles, toggleHelpful,
    togglePin, deleteDiscussion,
    fetchReplies, addReply, addReplyWithFiles,
    refetch: fetchDiscussions,
  };
};
