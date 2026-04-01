-- WILP Nexus DB (clean rebuild)
-- Run: psql -d "doubt_clearing.db" -f sql/01_schema.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop in dependency order
DROP TABLE IF EXISTS response_feedback CASCADE;
DROP TABLE IF EXISTS feedback CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS responses CASCADE;
DROP TABLE IF EXISTS doubts CASCADE;
DROP TABLE IF EXISTS student_subjects CASCADE;
DROP TABLE IF EXISTS faculty_subjects CASCADE;
DROP TABLE IF EXISTS subjects CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Users
CREATE TABLE users (
  email         text PRIMARY KEY,
  name          text NOT NULL,
  avatar        text,
  job_title     text,
  industry      text,
  role          text NOT NULL DEFAULT 'student',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE users
  ADD CONSTRAINT chk_users_role
  CHECK (role IN ('student','faculty','ta','mentor','moderator','admin','professional'));

-- Subjects
CREATE TABLE subjects (
  id         serial PRIMARY KEY,
  code       text,
  name       text NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_subjects_name UNIQUE (name)
);

-- Faculty -> Subjects mapping
CREATE TABLE faculty_subjects (
  faculty_email text NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  subject_id    int  NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (faculty_email, subject_id)
);

-- Student -> Subjects enrollment (courses purchased)
CREATE TABLE student_subjects (
  student_email text NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  subject_id    int  NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_email, subject_id)
);

-- Doubts
CREATE TABLE doubts (
  uuid       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text NOT NULL,
  description text NOT NULL,

  subject_id int NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,

  topic      text,
  category   text NOT NULL,

  status     text NOT NULL DEFAULT 'unanswered',
  response_count int NOT NULL DEFAULT 0,

  author_email text NOT NULL REFERENCES users(email) ON DELETE RESTRICT,

  image_url   text,

  is_anonymous boolean NOT NULL DEFAULT false,
  anonymous_label text,

  is_faq      boolean NOT NULL DEFAULT false,
  faq_marked_by text,
  faq_marked_at timestamptz,

  collaborative_answer_content text,
  collaborative_answer_updated_by text,
  collaborative_answer_updated_at timestamptz,

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE doubts
  ADD CONSTRAINT chk_doubts_status
  CHECK (status IN ('unanswered','answered','resolved'));

CREATE INDEX IF NOT EXISTS idx_doubts_subject_id ON doubts(subject_id);
CREATE INDEX IF NOT EXISTS idx_doubts_author_email ON doubts(author_email);
CREATE INDEX IF NOT EXISTS idx_doubts_created_at ON doubts(created_at DESC);

-- Responses
CREATE TABLE responses (
  uuid uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doubt_uuid uuid NOT NULL REFERENCES doubts(uuid) ON DELETE CASCADE,

  content text NOT NULL,

  -- NOTE: keep the legacy column name used in the codebase
  responser_email text NOT NULL REFERENCES users(email) ON DELETE RESTRICT,

  helpful_count int NOT NULL DEFAULT 0,
  likes int NOT NULL DEFAULT 0,

  is_resolved boolean NOT NULL DEFAULT false,
  is_faculty_verified boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_responses_doubt_uuid ON responses(doubt_uuid);
CREATE INDEX IF NOT EXISTS idx_responses_responser_email ON responses(responser_email);

-- Auto-maintain doubt response_count + status
CREATE OR REPLACE FUNCTION trg_responses_after_insert() RETURNS trigger AS $$
BEGIN
  UPDATE doubts
  SET
    response_count = response_count + 1,
    status = CASE WHEN status = 'unanswered' THEN 'answered' ELSE status END,
    updated_at = now()
  WHERE uuid = NEW.doubt_uuid;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS responses_after_insert ON responses;
CREATE TRIGGER responses_after_insert
AFTER INSERT ON responses
FOR EACH ROW
EXECUTE FUNCTION trg_responses_after_insert();

-- Feedback (general)
CREATE TABLE feedback (
  id bigserial PRIMARY KEY,
  user_email text,
  category text NOT NULL,
  content text NOT NULL,
  rating int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Feedback on responses
CREATE TABLE response_feedback (
  id bigserial PRIMARY KEY,
  response_uuid uuid NOT NULL REFERENCES responses(uuid) ON DELETE CASCADE,
  rating int NOT NULL,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Notifications
CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  user_id text,
  user_role text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'info',
  related_doubt_id text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
