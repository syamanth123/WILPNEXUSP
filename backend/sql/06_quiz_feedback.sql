-- Faculty feedback on individual quiz results
CREATE TABLE IF NOT EXISTS quiz_feedback (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_result_id  UUID NOT NULL REFERENCES quiz_results(id) ON DELETE CASCADE,
  faculty_name    TEXT NOT NULL,
  feedback_text   TEXT NOT NULL DEFAULT '',
  resources       TEXT NOT NULL DEFAULT '',
  flag            TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_feedback_result ON quiz_feedback(quiz_result_id);
