-- ──────────────────────────────────────────────────────
-- 04_new_tables.sql – Discussions, Community Messages,
-- Knowledge Base, Profiles, Quiz Results
-- ──────────────────────────────────────────────────────

-- Discussions
CREATE TABLE IF NOT EXISTS discussions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  posted_by   TEXT NOT NULL,
  workspace   TEXT NOT NULL DEFAULT 'mathematics',
  type        TEXT NOT NULL DEFAULT 'Discussion',
  topics      TEXT[] DEFAULT '{}',
  attachment  TEXT,
  reply_count INT  NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Community Messages (Collaborative Chat per doubt)
CREATE TABLE IF NOT EXISTS community_messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doubt_id         TEXT NOT NULL,
  sender_name      TEXT NOT NULL,
  sender_avatar    TEXT NOT NULL DEFAULT '',
  sender_avatar_url TEXT,
  sender_role      TEXT NOT NULL DEFAULT 'student',
  content          TEXT NOT NULL,
  reply_to_id      UUID,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_community_messages_doubt ON community_messages(doubt_id);

-- Knowledge Base
CREATE TABLE IF NOT EXISTS knowledge_base (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  description TEXT,
  file_type   TEXT NOT NULL,
  file_url    TEXT NOT NULL,
  file_name   TEXT NOT NULL,
  file_size   INT  NOT NULL DEFAULT 0,
  workspace   TEXT NOT NULL DEFAULT 'mathematics',
  uploaded_by TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Profiles (extended user profiles for Lovable features)
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  avatar      TEXT NOT NULL DEFAULT '',
  avatar_url  TEXT,
  role        TEXT NOT NULL DEFAULT 'student',
  job_title   TEXT,
  industry    TEXT,
  semester    TEXT,
  department  TEXT,
  subjects    TEXT[] DEFAULT '{}',
  program     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Quiz Results
CREATE TABLE IF NOT EXISTS quiz_results (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_name         TEXT NOT NULL,
  workspace            TEXT NOT NULL DEFAULT 'mathematics',
  score                INT  NOT NULL,
  total_questions      INT  NOT NULL,
  percentage           INT  NOT NULL,
  recommendation_level TEXT NOT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
