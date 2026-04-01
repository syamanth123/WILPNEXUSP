// src/hooks/useBookmarks.ts
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';

export type Bookmark = {
  id: string;
  user_email: string;
  target_type: 'doubt' | 'discussion' | 'knowledge_base';
  target_id: string;
  note: string;
  created_at: string;
  target_title?: string;
  target_status?: string;
};

export type BookmarkCounts = {
  doubt: number;
  discussion: number;
  knowledge_base: number;
};

export function useBookmarks(targetType?: string) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [counts, setCounts] = useState<BookmarkCounts>({ doubt: 0, discussion: 0, knowledge_base: 0 });
  const [loading, setLoading] = useState(true);

  const fetchBookmarks = useCallback(async () => {
    try {
      const qs = targetType ? `?type=${encodeURIComponent(targetType)}` : '';
      const [list, c] = await Promise.all([
        api<Bookmark[]>(`/bookmarks${qs}`),
        api<BookmarkCounts>('/bookmarks/counts'),
      ]);
      setBookmarks(list);
      setCounts(c);
    } catch (err) {
      console.error('Failed to fetch bookmarks:', err);
    } finally {
      setLoading(false);
    }
  }, [targetType]);

  useEffect(() => {
    fetchBookmarks();
  }, [fetchBookmarks]);

  const toggleBookmark = async (targetType: string, targetId: string, note?: string) => {
    const result = await api<{ bookmarked: boolean; message: string }>('/bookmarks/toggle', {
      method: 'POST',
      body: JSON.stringify({ target_type: targetType, target_id: targetId, note }),
    });
    await fetchBookmarks();
    return result;
  };

  const checkBookmarked = async (targetType: string, targetId: string) => {
    const result = await api<{ bookmarked: boolean }>(`/bookmarks/check?target_type=${targetType}&target_id=${targetId}`);
    return result.bookmarked;
  };

  const removeBookmark = async (bookmarkId: string) => {
    await api(`/bookmarks/${bookmarkId}`, { method: 'DELETE' });
    await fetchBookmarks();
  };

  return {
    bookmarks,
    counts,
    loading,
    refresh: fetchBookmarks,
    toggleBookmark,
    checkBookmarked,
    removeBookmark,
  };
}
