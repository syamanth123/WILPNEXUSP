-- 05_discussion_replies.sql – Discussion Replies table
-- Run: psql -d "doubt_clearing.db" -f sql/05_discussion_replies.sql

BEGIN;

CREATE TABLE IF NOT EXISTS discussion_replies (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  discussion_id    UUID NOT NULL REFERENCES discussions(id) ON DELETE CASCADE,
  posted_by        TEXT NOT NULL,
  content          TEXT NOT NULL,
  attachment       TEXT,
  file_urls        TEXT,
  helpful_count    INT  NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_discussion_replies_discussion ON discussion_replies(discussion_id);
CREATE INDEX IF NOT EXISTS idx_discussion_replies_created ON discussion_replies(created_at);

-- Trigger: auto-update reply_count on discussions when a reply is inserted
CREATE OR REPLACE FUNCTION trg_discussion_replies_after_insert() RETURNS trigger AS $$
BEGIN
  UPDATE discussions
  SET reply_count = reply_count + 1,
      updated_at  = now()
  WHERE id = NEW.discussion_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS discussion_replies_after_insert ON discussion_replies;
CREATE TRIGGER discussion_replies_after_insert
AFTER INSERT ON discussion_replies
FOR EACH ROW
EXECUTE FUNCTION trg_discussion_replies_after_insert();

-- Trigger: auto-update reply_count on discussions when a reply is deleted
CREATE OR REPLACE FUNCTION trg_discussion_replies_after_delete() RETURNS trigger AS $$
BEGIN
  UPDATE discussions
  SET reply_count = GREATEST(0, reply_count - 1),
      updated_at  = now()
  WHERE id = OLD.discussion_id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS discussion_replies_after_delete ON discussion_replies;
CREATE TRIGGER discussion_replies_after_delete
AFTER DELETE ON discussion_replies
FOR EACH ROW
EXECUTE FUNCTION trg_discussion_replies_after_delete();

COMMIT;
