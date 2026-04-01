const TOKEN_KEY = "wilp_token";
const USER_KEY = "wilp_user";

export type Role = "student" | "faculty" | "admin" | "ta";

export type SessionUser = {
  email: string;
  name: string;
  role: Role | string;
  avatar?: string | null;
  jobTitle?: string | null;
  industry?: string | null;
};

export type DemoLoginResponse = {
  token: string;
  user: SessionUser;
};

export function saveSession(token: string, user: SessionUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getSession(): { token: string | null; user: SessionUser | null } {
  const token = localStorage.getItem(TOKEN_KEY);
  const raw = localStorage.getItem(USER_KEY);
  let user: SessionUser | null = null;

  try {
    user = raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    user = null;
  }

  return { token, user };
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function demoLogin(role: "student" | "faculty"): Promise<DemoLoginResponse> {
  const res = await fetch(`/api/auth/mock-login?role=${role}`, {
    method: "GET",
  });

  if (!res.ok) {
    let body: any = null;
    try {
      body = await res.json();
    } catch {}
    throw new Error(body?.message || `Login failed (${res.status})`);
  }

  const data = (await res.json()) as DemoLoginResponse;

  if (!data?.token || !data?.user) {
    throw new Error("Login failed: invalid response from backend");
  }

  return data;
}
