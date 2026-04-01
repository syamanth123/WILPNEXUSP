// src/hooks/useDoubts.ts
import { useEffect, useState, useCallback } from "react";
import { api, getToken, toSafeArray } from "@/lib/api";
import type { Doubt, DoubtCategory } from "@/data/mockData";

export type DbDoubt = {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string;
  category: string;
  status: string;
  response_count: number;
  created_at: string;
  updated_at?: string;

  // primary (DB)
  image_url?: string | null;

  // ✅ backward compatibility (older API variants)
  imageUrl?: string | null;
  image?: string | null;

  is_faq?: boolean;
  faq_marked_by?: string | null;
  faq_marked_at?: string | null;

  collaborative_answer_content?: string | null;
  collaborative_answer_updated_by?: string | null;
  collaborative_answer_updated_at?: string | null;

  author_name?: string | null;
  author_email?: string | null;
  author_avatar?: string | null;
  author_job_title?: string | null;
  author_industry?: string | null;
  author_role?: string | null;

  // some older endpoints used these names
  author_id?: string | null;

  is_anonymous?: boolean;
  anonymous_label?: string | null;
};

type UiStatus = "unanswered" | "answered" | "resolved";

function normalizeStatus(s: string): UiStatus {
  const v = String(s || "").toLowerCase().trim();
  if (v === "open" || v === "unanswered" || v === "pending") return "unanswered";
  if (v === "answered") return "answered";
  if (v === "resolved" || v === "closed") return "resolved";
  return "unanswered";
}

function getRelativeTime(timestamp: string) {
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? "s" : ""} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
  return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
}

function mapCategory(raw: string): DoubtCategory {
  const v = String(raw || "").toLowerCase().trim();

  if (v === "concept") return "Concept";
  if (v === "assignment") return "Assignment";
  if (v === "exam") return "Exam";

  // ✅ common backend variants
  if (v === "project") return "Project";
  if (v === "lab") return "Lab";
  if (v === "other") return "Other";

  // fallback
  return "Concept";
}

/**
 * ✅ Normalize stored image path so UI always renders.
 * Handles values like:
 *  - "/uploads/x.png"
 *  - "/api/uploads/x.png"   (old / incorrect)
 *  - "uploads/x.png"
 *  - "api/uploads/x.png"
 */
function normalizeImagePath(p?: string | null) {
  let v = String(p || "").trim();
  if (!v) return undefined;

  // absolute => keep
  if (v.startsWith("http://") || v.startsWith("https://")) return v;

  // normalize common variants
  if (v.startsWith("/api/uploads/")) v = v.replace("/api/uploads/", "/uploads/");
  if (v.startsWith("api/uploads/")) v = v.replace("api/uploads/", "/uploads/");
  if (v.startsWith("uploads/")) v = `/${v}`;

  // ensure leading slash for relative paths
  if (!v.startsWith("/")) v = `/${v}`;

  return v;
}

// ✅ backend -> UI Doubt
export const toMockDoubtFormat = (d: DbDoubt): Doubt => {
  const createdAtIso = d.created_at || new Date().toISOString();
  const updatedAtIso = d.updated_at || d.created_at || new Date().toISOString();

  const status = normalizeStatus(d.status);

  const isAnonymous = Boolean((d as any).is_anonymous);
  const anonLabel =
    String((d as any).anonymous_label || "Working Professional").trim() ||
    "Working Professional";

  const collabContent = (d.collaborative_answer_content || "").trim();
  const collabUpdatedAt = d.collaborative_answer_updated_at || updatedAtIso;

  // ✅ image url can come in multiple keys from older endpoints
  const rawImage =
    d.image_url ?? (d as any).imageUrl ?? (d as any).image ?? null;

  const imageUrl = normalizeImagePath(rawImage);

  // ✅ author email can come as author_email OR author_id (older)
  const authorEmail =
    (d.author_email ??
      (d as any).author_id ??
      (d as any).authorEmail ??
      null) as any;

  return {
    id: d.id,
    title: d.title,
    description: d.description,
    subject: d.subject,
    topic: d.topic,

    category: mapCategory(d.category),

    studentName: isAnonymous ? anonLabel : d.author_name || "Student",
    studentAvatar: isAnonymous
      ? "WP"
      : d.author_avatar || (d.author_name?.[0]?.toUpperCase() ?? "S"),
    studentJobTitle: isAnonymous ? "" : d.author_job_title || "",
    studentIndustry: isAnonymous ? "" : d.author_industry || "",
    semester: undefined,

    timestamp: getRelativeTime(createdAtIso),

    status,
    responseCount: Number(d.response_count || 0),

    // ✅ important: this must be set for your Responses.tsx img rendering
    imageUrl,

    isAnonymous,

    // ✅ extras (optional fields in Doubt interface)
    createdAtIso,
    updatedAtIso,

    isFaq: Boolean(d.is_faq),
    faqMarkedBy: d.faq_marked_by ?? null,
    faqMarkedAt: d.faq_marked_at ?? null,

    authorEmail,

    collaborativeAnswer: collabContent
      ? {
          content: collabContent,
          lastUpdatedBy: d.collaborative_answer_updated_by || "Faculty",
          lastUpdatedAt: getRelativeTime(collabUpdatedAt),
        }
      : undefined,
  };
};

export const useDoubts = () => {
  const [doubts, setDoubts] = useState<DbDoubt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDoubts = useCallback(async () => {
    // Skip API call if not authenticated — avoids 401 spam
    if (!getToken()) {
      setDoubts([]);
      setError(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);

      const data = await api<unknown>("/doubts", { method: "GET" });
      setDoubts(toSafeArray<DbDoubt>(data));
    } catch (err: any) {
      console.error("Error fetching doubts:", err);
      setError(err?.message || "Failed to fetch doubts");
    } finally {
      setLoading(false);
    }
  }, []);

  const updateDoubt = useCallback(
    async (id: string, patch: any) => {
      if (!id || typeof id !== "string") throw new Error("updateDoubt called with invalid id");
      const safeId = encodeURIComponent(id);

      try {
        await api(`/doubts/${safeId}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
      } catch (err: any) {
        console.error("updateDoubt failed:", err);
        throw new Error(err?.message || "Failed to update doubt");
      }

      await fetchDoubts();
    },
    [fetchDoubts],
  );

  useEffect(() => {
    fetchDoubts();
  }, [fetchDoubts]);

  const getMockFormatDoubts = useCallback(() => doubts.map(toMockDoubtFormat), [doubts]);

  return {
    doubts,
    loading,
    error,
    refetch: fetchDoubts,
    updateDoubt,
    getMockFormatDoubts,
  };
};