// frontend/src/auth/auth.types.ts

export type UserRole =
  | "student"
  | "faculty"
  | "ta"
  | "mentor"
  | "moderator"
  | "admin"
  | "professional";

export type AuthUser = {
  id: string; // backend returns email as id
  email: string;
  name: string;
  avatar?: string | null;

  jobTitle?: string | null;
  industry?: string | null;

  role: UserRole;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};
