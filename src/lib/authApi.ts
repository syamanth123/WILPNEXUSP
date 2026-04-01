export type UserRole = "student" | "faculty" | "admin" | "ta";

export type AuthUser = {
  email: string;
  name?: string;
  role: string;
  avatar?: string;
  job_title?: string;
  industry?: string;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

const TOKEN_KEY = "wilp_token";
const USER_KEY = "wilp_user";

export function saveSession(token: string, user: AuthUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getSession(): { token: string | null; user: AuthUser | null } {
  const token = localStorage.getItem(TOKEN_KEY);
  const raw = localStorage.getItem(USER_KEY);
  const user = raw ? (JSON.parse(raw) as AuthUser) : null;
  return { token, user };
}

// Demo login hits backend: GET /api/auth/mock-login?role=student|faculty
export async function demoLogin(role: "student" | "faculty"): Promise<AuthResponse> {
  const res = await fetch(`/api/auth/mock-login?role=${role}`, { method: "GET" });
  if (!res.ok) {
    let body: any = null;
    try { body = await res.json(); } catch {}
    throw new Error(body?.message || `Login failed (${res.status})`);
  }
  return (await res.json()) as AuthResponse;
}
