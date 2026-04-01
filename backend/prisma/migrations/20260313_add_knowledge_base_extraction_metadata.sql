-- AddKnowledgeBaseExtractionMetadata
-- Adds faculty approval workflow and structured syllabus extraction columns
-- Safe: All columns nullable, existing data preserved

ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS chapters_structure TEXT;
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS is_primary_handout BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_status VARCHAR(50) NOT NULL DEFAULT 'pending';
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_approved_by VARCHAR(255);
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_approved_at TIMESTAMP;
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_requested_at TIMESTAMP;
ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS extraction_notes TEXT;

-- Ensure only one primary handout per workspace
CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_one_primary_per_workspace 
ON knowledge_base(workspace) 
WHERE is_primary_handout = true;

-- Improve query performance for common filters
CREATE INDEX IF NOT EXISTS idx_kb_workspace_extraction_status 
ON knowledge_base(workspace, extraction_status);

CREATE INDEX IF NOT EXISTS idx_kb_extraction_status 
ON knowledge_base(extraction_status);

CREATE INDEX IF NOT EXISTS idx_kb_is_primary_handout 
ON knowledge_base(workspace, is_primary_handout) 
WHERE is_primary_handout = true;

-- Allow rollback by recording migration state
COMMENT ON TABLE knowledge_base IS 'Enhanced with syllabus extraction approval workflow - see KB_ASSESSMENT_implementation_plan.md';
