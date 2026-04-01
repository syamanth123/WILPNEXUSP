-- ============================================================
-- 10: Course Handout → Structured Syllabus Modules & Topics
-- ============================================================

-- Stores AI-extracted structured syllabus data as JSON:
-- { "courseName": "...", "markComponents": [...], "textbooks": [...],
--   "referenceBooks": [...], "modules": [ { "name": "...", "topics": ["..."] } ] }
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS syllabus_modules JSONB;

-- Index for faster JSONB queries
CREATE INDEX IF NOT EXISTS idx_kb_syllabus_modules
  ON knowledge_base USING GIN (syllabus_modules) WHERE syllabus_modules IS NOT NULL;
