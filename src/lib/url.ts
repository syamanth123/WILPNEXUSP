// src/lib/url.ts

const RAW_API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string) || "/api";

/**
 * Strips /api suffix to get the origin (empty string for relative proxy paths).
 */
export function getApiOrigin() {
  return RAW_API_BASE.replace(/\/api\/?$/, "");
}

/**
 * Converts:
 *  - "/uploads/x.png" => "http://localhost:3000/uploads/x.png"
 *  - "uploads/x.png"  => "http://localhost:3000/uploads/x.png"
 *  - "http://localhost:3000/uploads/x.png" => same
 */
export function normalizeUploadUrl(url?: string | null) {
  if (!url) return null;

  // already absolute
  if (url.startsWith("http://") || url.startsWith("https://")) return url;

  const origin = getApiOrigin();
  if (url.startsWith("/")) return `${origin}${url}`;
  return `${origin}/${url}`;
}
