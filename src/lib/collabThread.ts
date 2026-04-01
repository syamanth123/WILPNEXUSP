// src/lib/collabThread.ts

export type CollabMessage = {
  id: string;
  authorName: string;
  authorRole?: string;
  authorAvatar?: string | null;
  content: string;
  createdAt: string; // ISO (or fallback ISO)
};

function safeJsonParse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function safeToIso(input: any): string {
  // ✅ Always returns a valid ISO string, never throws
  if (input === undefined || input === null) return new Date().toISOString();

  const s = String(input).trim();
  if (!s) return new Date().toISOString();

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    // handles values like: "Just now", "2h ago", "Invalid Date", etc.
    return new Date().toISOString();
  }

  try {
    return d.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

export function parseCollaborativeThread(opts: {
  content: string | null | undefined;
  lastUpdatedBy?: string | null;
  lastUpdatedAt?: string | null;
}): CollabMessage[] {
  const raw = String(opts.content || "").trim();
  if (!raw) return [];

  // ✅ If content is JSON array, treat it as a thread
  const asArr = safeJsonParse<any>(raw);
  if (Array.isArray(asArr)) {
    return asArr
      .filter((m) => m && typeof m === "object")
      .map((m) => ({
        id: String(m.id || cryptoRandomId()),
        authorName: String(m.authorName || m.author || "Community"),
        authorRole: m.authorRole ? String(m.authorRole) : undefined,
        authorAvatar: typeof m.authorAvatar === "string" ? m.authorAvatar : null,
        content: String(m.content || ""),
        // ✅ IMPORTANT: never call toISOString on invalid dates
        createdAt: safeToIso(m.createdAt),
      }))
      .filter((m) => m.content.trim().length > 0);
  }

  // ✅ Backward compatible plain text → single message
  return [
    {
      id: cryptoRandomId(),
      authorName: String(opts.lastUpdatedBy || "Community"),
      content: raw,
      // ✅ IMPORTANT: opts.lastUpdatedAt might be "Just now" (UI string). Don’t crash.
      createdAt: safeToIso(opts.lastUpdatedAt),
    },
  ];
}

export function appendCollaborativeMessage(
  thread: CollabMessage[],
  msg: Omit<CollabMessage, "id" | "createdAt"> & { createdAt?: string },
): CollabMessage[] {
  const next: CollabMessage = {
    id: cryptoRandomId(),
    authorName: msg.authorName,
    authorRole: msg.authorRole,
    authorAvatar: msg.authorAvatar ?? null,
    content: msg.content,
    createdAt: safeToIso(msg.createdAt),
  };

  return [...thread, next].filter((m) => m.content.trim().length > 0);
}

export function serializeCollaborativeThread(thread: CollabMessage[]): string {
  return JSON.stringify(thread);
}

export function formatTimeAgo(iso: string) {
  const d = new Date(String(iso || "").trim());
  const ts = d.getTime();
  if (Number.isNaN(ts)) return "Just now";

  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hrs < 24) return `${hrs}h ago`;
  return `${days}d ago`;
}

function cryptoRandomId() {
  // crypto.randomUUID may not exist in older browsers; fall back safely
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
}
