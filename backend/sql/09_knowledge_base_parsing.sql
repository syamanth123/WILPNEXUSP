-- ============================================================
-- Knowledge Base: AI-Parsed Content & Syllabus Organization
-- ============================================================

-- Parsed content from AI analysis on upload
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS parsed_content TEXT;

-- Extracted chapters/modules for syllabus organization
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS chapters TEXT;

-- AI-generated summary of the document
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS summary TEXT;

-- Parse status: pending, parsing, completed, failed
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS parse_status TEXT NOT NULL DEFAULT 'pending';

-- Index for faster workspace + parse_status queries
CREATE INDEX IF NOT EXISTS idx_kb_workspace_parse
  ON knowledge_base (workspace, parse_status);
