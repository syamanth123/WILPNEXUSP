-- Optimize Knowledge Base Chunks search (used by tutor-search and quiz generator)
-- Gin index for fast text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Create table if not exists (handling migration gap)
CREATE TABLE IF NOT EXISTS knowledge_base_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kb_id UUID NOT NULL,
  content TEXT NOT NULL,
  chunk_index INT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_chunks_content_trgm ON knowledge_base_chunks USING gin (content gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_kb_id ON knowledge_base_chunks(kb_id);

-- Optimize Doubts search (used by tutor-search)
ALTER TABLE doubts ADD COLUMN IF NOT EXISTS upvotes INT DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_doubts_title_trgm ON doubts USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_doubts_desc_trgm ON doubts USING gin (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_doubts_upvotes ON doubts(upvotes DESC);

-- Optimize Files retrieval
CREATE INDEX IF NOT EXISTS idx_kb_workspace ON knowledge_base(workspace);

-- Optimize Quiz Results analytics
CREATE INDEX IF NOT EXISTS idx_quiz_results_workspace ON quiz_results(workspace);
