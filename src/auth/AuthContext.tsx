import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken as persistToken } from "@/lib/api";
import type { AuthResponse, AuthUser, UserRole } from "./auth.types";

type AuthState = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  loginDemo: (role: UserRole) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const USER_KEY = "wilp_user";

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

// ✅ keep REAL role values (student/faculty/ta/mentor/moderator/admin)
function normalizeRole(role: any): UserRole {
  const r = String(role || "").toLowerCase().trim();
  if (r === "student") return "student";
  if (r === "faculty") return "faculty";
  if (r === "ta") return "ta";
  if (r === "mentor") return "mentor";
  if (r === "moderator") return "moderator";
  if (r === "admin") return "admin";
  if (r === "professional") return "professional";
  return "student";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function persistUser(nextUser: AuthUser | null) {
    if (nextUser) localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    else localStorage.removeItem(USER_KEY);
  }

  function logout() {
    setUser(null);
    setToken(null);
    persistToken(null);
    persistUser(null);
  }

  async function refreshMe() {
    const currentToken = getToken(); // ✅ IMPORTANT: uses fallback keys too
    if (!currentToken) {
      logout();
      return;
    }

    try {
      const me = await api<AuthUser>("/auth/me", { method: "GET" });

      const safeMe: AuthUser = {
        ...me,
        role: normalizeRole((me as any)?.role),
      };

      // keep state in sync
      setUser(safeMe);
      setToken(currentToken);

      // persist (canonical)
      persistToken(currentToken);
      persistUser(safeMe);
    } catch (e) {
      // Any 401 or backend error -> clear auth
      logout();
      throw e;
    }
  }

  async function loginDemo(role: UserRole) {
    // backend returns: { token, user }
    const res = await api<AuthResponse>(`/auth/mock-login?role=${role}`, { method: "GET" });

    const rawUser: any = (res as any)?.user ?? null;
    const rawToken: any = (res as any)?.token ?? null;

    if (!rawUser) throw new Error("Login failed: user missing from response");
    if (!rawToken) throw new Error("Login failed: token missing from response");

    const nextToken = String(rawToken);

    // persist token first so api() includes Authorization immediately
    persistToken(nextToken);
    setToken(nextToken);

    const safeUser: AuthUser = {
      ...rawUser,
      role: normalizeRole(rawUser?.role ?? role),
    };

    setUser(safeUser);
    persistUser(safeUser);

    // ✅ optional: refreshMe to confirm token is valid and sync latest user
    await refreshMe();
  }

  useEffect(() => {
    const savedToken = getToken(); // ✅ IMPORTANT
    const savedUser = safeJsonParse<AuthUser>(localStorage.getItem(USER_KEY));

    setToken(savedToken);
    setUser(savedUser);

    (async () => {
      try {
        if (savedToken) await refreshMe();
      } catch {
        // refreshMe already logged out
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, token, loading, loginDemo, logout, refreshMe }),
    [user, token, loading, loginDemo, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}