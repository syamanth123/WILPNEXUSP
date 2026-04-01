// src/hooks/useResponses.ts
import { useEffect, useState, useCallback } from "react";
import { api, toSafeArray } from "@/lib/api";

export interface DbResponse {
  id: string;
  doubt_id: string;
  content: string;
  created_at: string;

  helpful_count?: number;
  likes?: number;
  is_resolved?: boolean;
  is_faculty_verified?: boolean;

  author_id: string;
  author_name: string;
  author_avatar: string | null;
  author_job_title: string | null;
  author_industry: string | null;
  author_role: string | null;
}

const getRelativeTime = (timestamp: string) => {
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now.getTime() - then.getTime();

  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} minute${mins > 1 ? "s" : ""} ago`;
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
  return `${days} day${days > 1 ? "s" : ""} ago`;
};

export const toMockResponseFormat = (r: DbResponse) => ({
  id: r.id,
  doubtId: r.doubt_id,
  content: r.content,

  responderName: r.author_name || "User",
  responderJobTitle: r.author_job_title || "",
  responderIndustry: r.author_industry || "",

  responderType: ["faculty", "ta", "mentor", "admin", "moderator"].includes(
    String(r.author_role || "").toLowerCase(),
  )
    ? "teacher"
    : "peer",

  responderAvatar: r.author_avatar || (r.author_name?.[0]?.toUpperCase() ?? "U"),

  timestamp: getRelativeTime(r.created_at),

  likes: Number(r.likes || 0),
  helpfulCount: Number(r.helpful_count || 0),

  isResolved: !!r.is_resolved,
  isFacultyVerified: !!r.is_faculty_verified,
});

export const useResponses = (doubtId?: string) => {
  const [responses, setResponses] = useState<DbResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(!!doubtId);
  const [error, setError] = useState<string | null>(null);

  const fetchResponses = useCallback(async () => {
    if (!doubtId) {
      setResponses([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const safeId = encodeURIComponent(doubtId);

      const data = await api<unknown>(
        `/doubts/${safeId}/responses`,
        { method: "GET" },
      );

      setResponses(toSafeArray<DbResponse>(data));
    } catch (err: any) {
      console.error("Error fetching responses:", err);
      setError(err?.message || "Failed to fetch responses");
      setResponses([]);
    } finally {
      setLoading(false);
    }
  }, [doubtId]);

  const addResponse = useCallback(
    async (payload: { content: string }) => {
      if (!doubtId) throw new Error("Missing doubtId");
      const safeId = encodeURIComponent(doubtId);

      const created = await api<DbResponse>(
        `/doubts/${safeId}/responses`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      await fetchResponses();
      return created;
    },
    [doubtId, fetchResponses],
  );

  const updateResponse = useCallback(
    async (
      responseId: string,
      updates: {
        content?: string;
        likes?: number;
        helpful_count?: number;
        is_resolved?: boolean;
      },
    ) => {
      if (!doubtId) throw new Error("Missing doubtId");
      if (!responseId) throw new Error("Missing responseId");

      const safeDoubt = encodeURIComponent(doubtId);
      const safeResp = encodeURIComponent(responseId);

      const updated = await api<DbResponse>(
        `/doubts/${safeDoubt}/responses/${safeResp}`,
        {
          method: "PATCH",
          body: JSON.stringify(updates),
        },
      );

      await fetchResponses();
      return updated;
    },
    [doubtId, fetchResponses],
  );

  /**
   * ✅ Helpful toggle support
   * UI computes the next count (click once -> +1, click again -> -1).
   * Backend stores a plain integer, so we just persist the computed value.
   */
  const toggleHelpful = useCallback(
    async (responseId: string, nextHelpfulCount: number) => {
      const safeNext = Math.max(0, Number(nextHelpfulCount || 0));
      return updateResponse(responseId, { helpful_count: safeNext });
    },
    [updateResponse],
  );

  const verifyResponse = useCallback(
    async (responseId: string) => {
      if (!doubtId) throw new Error("Missing doubtId");

      const safeDoubt = encodeURIComponent(doubtId);
      const safeResp = encodeURIComponent(responseId);

      await api(
        `/doubts/${safeDoubt}/responses/${safeResp}/verify`,
        { method: "PATCH" },
      );

      await fetchResponses();
    },
    [doubtId, fetchResponses],
  );

  const resolveResponse = useCallback(
    async (responseId: string) => {
      if (!doubtId) throw new Error("Missing doubtId");

      const safeDoubt = encodeURIComponent(doubtId);
      const safeResp = encodeURIComponent(responseId);

      await api(
        `/doubts/${safeDoubt}/responses/${safeResp}/resolve`,
        { method: "PATCH" },
      );

      await fetchResponses();
    },
    [doubtId, fetchResponses],
  );

  useEffect(() => {
    fetchResponses();
  }, [fetchResponses]);

  return {
    responses,
    loading,
    error,
    addResponse,
    updateResponse,
    toggleHelpful,
    verifyResponse,
    resolveResponse,
    refetch: fetchResponses,
  };
};