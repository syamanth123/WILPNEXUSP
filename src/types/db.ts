// src/types/db.ts
// ✅ Supabase removed. These are plain TypeScript types for your app.

export type UUID = string;

export interface DoubtRow {
  id: UUID;
  title: string;
  description: string;
  subject: string;
  topic: string;
  category: string;
  status: string;

  response_count: number;

  image_url: string | null;
  is_anonymous: boolean | null;
  semester: string | null;

  student_name: string;
  student_avatar: string;
  student_job_title: string | null;
  student_industry: string | null;

  collaborative_answer_content: string | null;
  collaborative_answer_updated_at: string | null;
  collaborative_answer_updated_by: string | null;

  created_at: string;
  updated_at: string;
}

export interface ResponseRow {
  id: UUID;
  doubt_id: UUID;
  content: string;

  responder_name: string;
  responder_job_title: string | null;
  responder_industry: string | null;
  responder_type: string;
  responder_avatar: string;

  likes: number;
  is_liked: boolean | null;

  helpful_count: number;
  is_helpful_clicked: boolean | null;

  is_resolved: boolean | null;
  is_faculty_verified: boolean | null;

  created_at: string;
}

export interface NotificationRow {
  id: UUID;
  user_id: UUID;
  user_role: string;

  title: string;
  message: string;
  type: string;

  is_read: boolean;
  related_doubt_id: UUID | null;

  created_at: string;
}

export interface FacultyActivityRow {
  id: UUID;
  faculty_id: UUID;

  action_type: string;
  doubt_title: string;
  doubt_id: UUID | null;

  created_at: string;
}
