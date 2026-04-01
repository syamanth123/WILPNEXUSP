// frontend/src/lib/fileUrl.ts
const RAW_ORIGIN =
  (import.meta.env.VITE_BACKEND_ORIGIN as string) ||
  (import.meta.env.VITE_API_BASE_URL as string) ||
  "/api";

function normalizeOrigin(origin: string) {
  let o = String(origin || "/api").trim();
  if (!o) return "";
  o = o.endsWith("/") ? o.slice(0, -1) : o;

  // ✅ if someone passes ".../api" as origin, strip it
  if (o.endsWith("/api")) o = o.slice(0, -4);

  return o;
}

const BACKEND_ORIGIN = normalizeOrigin(RAW_ORIGIN);

function normalizeFilePath(path: string) {
  let p = String(path || "").trim();
  if (!p) return "";

  // ✅ Fix common old stored values:
  // "/api/uploads/xxx" -> "/uploads/xxx"
  if (p.startsWith("/api/uploads/")) p = p.replace("/api/uploads/", "/uploads/");

  // ✅ Another common case:
  // "api/uploads/xxx" -> "/uploads/xxx"
  if (p.startsWith("api/uploads/")) p = p.replace("api/uploads/", "/uploads/");

  // ✅ "uploads/xxx" -> "/uploads/xxx"
  if (p.startsWith("uploads/")) p = `/${p}`;

  return p;
}

export function toPublicFileUrl(url?: string | null) {
  const uRaw = String(url || "").trim();
  if (!uRaw) return undefined;

  // already absolute
  if (uRaw.startsWith("http://") || uRaw.startsWith("https://")) return uRaw;

  const u = normalizeFilePath(uRaw);
  if (!u) return undefined;

  if (u.startsWith("/")) return `${BACKEND_ORIGIN}${u}`;
  return `${BACKEND_ORIGIN}/${u}`;
}