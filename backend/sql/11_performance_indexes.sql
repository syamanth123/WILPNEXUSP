-- Migration 11: Performance indexes for known slow queries
-- Fixes: missing composite index (subject_id, status), full-text search on doubts

-- Composite index for doubt filtering (faculty dashboard, student feed)
CREATE INDEX IF NOT EXISTS idx_doubts_subject_status
  ON doubts (subject_id, status);

-- Index for doubt search by author (My Doubts view)
CREATE INDEX IF NOT EXISTS idx_doubts_author_email
  ON doubts (author_email);

-- Index for responses lookup by doubt (avoid N+1 in getResponsesForDoubt)
CREATE INDEX IF NOT EXISTS idx_responses_doubt_uuid
  ON responses (doubt_uuid);

-- Full-text search index on doubt title + description
CREATE INDEX IF NOT EXISTS idx_doubts_search
  ON doubts USING gin (to_tsvector('english', COALESCE(title, '') || ' ' || COALESCE(description, '')));

-- Index for notifications by user + read status
CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON notifications (user_email, is_read);

-- Index for quiz results by user
CREATE INDEX IF NOT EXISTS idx_quiz_results_user
  ON quiz_results (user_email);

-- Index for knowledge_base by workspace/uploaded_by
CREATE INDEX IF NOT EXISTS idx_kb_uploaded_by
  ON knowledge_base (uploaded_by);

-- Index for XP leaderboard
CREATE INDEX IF NOT EXISTS idx_user_xp_total
  ON user_xp (total_xp DESC);
