CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DROP TABLE IF EXISTS responses;
DROP TABLE IF EXISTS doubts;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  email        VARCHAR(255) PRIMARY KEY,
  name         VARCHAR(120) NOT NULL,
  avatar       TEXT,
  job_title    VARCHAR(120),
  industry     VARCHAR(120),
  role         VARCHAR(60) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users
  ADD CONSTRAINT chk_users_role
  CHECK (role IN ('student','mentor','moderator','admin','professional'));

CREATE TABLE doubts (
  uuid            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title           VARCHAR(200) NOT NULL,
  description     TEXT NOT NULL,
  subject         VARCHAR(120),
  topic           VARCHAR(120),
  category        VARCHAR(120),
  status          VARCHAR(30) NOT NULL DEFAULT 'open',
  author_email    VARCHAR(255) NOT NULL,
  response_count  INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  image_url       TEXT,

  CONSTRAINT fk_doubts_author
    FOREIGN KEY (author_email) REFERENCES users(email)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
);

ALTER TABLE doubts
  ADD CONSTRAINT chk_doubts_status
  CHECK (status IN ('open','answered','closed','archived'));

CREATE TABLE responses (
  uuid             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doubt_uuid       UUID NOT NULL,
  content          TEXT NOT NULL,
  responser_email  VARCHAR(255) NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_responses_doubt
    FOREIGN KEY (doubt_uuid) REFERENCES doubts(uuid)
    ON UPDATE CASCADE
    ON DELETE CASCADE,

  CONSTRAINT fk_responses_responser
    FOREIGN KEY (responser_email) REFERENCES users(email)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
);

CREATE INDEX idx_doubts_author_email ON doubts(author_email);
CREATE INDEX idx_doubts_status ON doubts(status);
CREATE INDEX idx_doubts_created_at ON doubts(created_at);

CREATE INDEX idx_responses_doubt_uuid ON responses(doubt_uuid);
CREATE INDEX idx_responses_responser_email ON responses(responser_email);
CREATE INDEX idx_responses_created_at ON responses(created_at);

CREATE OR REPLACE FUNCTION fn_update_response_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE doubts
      SET response_count = response_count + 1
    WHERE uuid = NEW.doubt_uuid;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE doubts
      SET response_count = GREATEST(response_count - 1, 0)
    WHERE uuid = OLD.doubt_uuid;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_responses_count_insert ON responses;
DROP TRIGGER IF EXISTS trg_responses_count_delete ON responses;

CREATE TRIGGER trg_responses_count_insert
AFTER INSERT ON responses
FOR EACH ROW
EXECUTE FUNCTION fn_update_response_count();

CREATE TRIGGER trg_responses_count_delete
AFTER DELETE ON responses
FOR EACH ROW
EXECUTE FUNCTION fn_update_response_count();
