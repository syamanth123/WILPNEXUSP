// src/lib/api.ts

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string) || "/api";

/**
 * Normalize base:
 * - "/api" => "/api"
 * - "http://localhost:3000/api" => "http://localhost:3000/api"
 * - "http://localhost:3000/api/" => "http://localhost:3000/api"
 * - "" => "/api"
 */
function normalizeBase(base: string) {
  const b = String(base || "/api").trim();
  if (!b) return "/api";
  return b.endsWith("/") ? b.slice(0, -1) : b;
}

const API_BASE = normalizeBase(RAW_BASE);

function toPositiveInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

const DEFAULT_API_TIMEOUT_MS = toPositiveInt(import.meta.env.VITE_API_TIMEOUT_MS, 15000);

export type ApiError = {
  statusCode?: number;
  message?: string;
  error?: string;
  details?: any;
};

export type ApiSuccessEnvelope<T = unknown> = {
  success: true;
  data: T;
  timestamp?: string;
  path?: string;
};

export type ApiRequestOptions = RequestInit & {
  timeoutMs?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isApiSuccessEnvelope<T = unknown>(value: unknown): value is ApiSuccessEnvelope<T> {
  if (!isRecord(value)) return false;
  if (value.success !== true) return false;
  if (!Object.prototype.hasOwnProperty.call(value, "data")) return false;

  const hasEnvelopeMarkers =
    typeof value.timestamp === "string"
    || typeof value.path === "string";

  return hasEnvelopeMarkers;
}

export function unwrapApiSuccessData<T>(value: unknown): T {
  if (isApiSuccessEnvelope<T>(value)) {
    return value.data;
  }
  return value as T;
}

export function toSafeArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function toSafeRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function toSafeString(value: unknown, fallback = ""): string {
  const normalized = String(value ?? "").trim();
  return normalized.length > 0 ? normalized : fallback;
}

function toReadableMessage(input: any, fallback: string): string {
  if (Array.isArray(input)) {
    const parts = input
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0);
    if (parts.length > 0) return parts.join('; ');
    return fallback;
  }

  const asString = String(input || '').trim();
  return asString.length > 0 ? asString : fallback;
}

/**
 * ✅ Your app’s canonical key
 */
export const TOKEN_KEY = "wilp_token";

/**
 * ✅ Backward/compat keys (because you manually stored "token" earlier)
 * If you already use different keys anywhere else, add them here.
 */
const FALLBACK_TOKEN_KEYS = ["token", "access_token", "jwt"];

function readFirstToken(): string | null {
  // Prefer canonical key
  const primary = localStorage.getItem(TOKEN_KEY);
  if (primary) return primary;

  // Fallback keys
  for (const k of FALLBACK_TOKEN_KEYS) {
    const v = localStorage.getItem(k);
    if (v) return v;
  }

  return null;
}

export function getToken() {
  return readFirstToken();
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    // Keep compatibility (optional): also write to "token"
    // localStorage.setItem("token", token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    // localStorage.removeItem("token");
  }
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  for (const k of FALLBACK_TOKEN_KEYS) localStorage.removeItem(k);
  localStorage.removeItem("user");
}

function createTimeoutController(timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => globalThis.clearTimeout(timeoutId),
  };
}

function isFormData(body: any): body is FormData {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function joinUrl(base: string, path: string) {
  const p = String(path || "").trim();
  if (!p) return base;

  // Allow passing full absolute URLs (rare but safe)
  if (/^https?:\/\//i.test(p)) return p;

  const safePath = p.startsWith("/") ? p : `/${p}`;
  return `${base}${safePath}`;
}

async function parseResponse(res: Response) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();

  if (ct.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  const text = await res.text().catch(() => "");
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function api<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  const timeoutMs = toPositiveInt(options.timeoutMs, DEFAULT_API_TIMEOUT_MS);

  // ✅ Attach token
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const body = options.body as any;

  // ✅ Only set JSON content-type when sending JSON (never for FormData)
  if (body != null && !isFormData(body) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const url = joinUrl(API_BASE, path);
  const timeoutController = createTimeoutController(timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || timeoutController.signal,
    });
  } catch (error: any) {
    if (timeoutController.didTimeout() && error?.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    timeoutController.cleanup();
  }

  const parsed = await parseResponse(res);

  if (!res.ok) {
    if (res.status === 401) {
      console.error("[API 401]", {
        url,
        apiBase: API_BASE,
        hasToken: !!token,
        tokenKeyPresent: !!localStorage.getItem(TOKEN_KEY),
        tokenPreview: token ? `${token.slice(0, 12)}...` : null,
      });

      // ✅ Optional: clear invalid tokens automatically
      // Uncomment if you want auto-logout on 401:
      // clearAuth();
    }

    const errObj: ApiError =
      typeof parsed === "object" && parsed
        ? {
            statusCode: (parsed as any).statusCode ?? res.status,
            message: toReadableMessage((parsed as any).message, res.statusText),
            error: (parsed as any).error,
            details: parsed,
          }
        : {
            statusCode: res.status,
            message: String(parsed || res.statusText),
          };

    const e = new Error(errObj.message || "API request failed");
    (e as any).statusCode = errObj.statusCode ?? res.status;
    (e as any).details = errObj.details ?? parsed;
    (e as any).raw = errObj;
    throw e;
  }

  return unwrapApiSuccessData<T>(parsed);
}