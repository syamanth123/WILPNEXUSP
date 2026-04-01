-- AI Chat History: persist student AI tutor conversations
-- Each session has a title and belongs to a user (by email/id)
-- Each message is stored with sender (user/ai) and content

CREATE TABLE IF NOT EXISTS ai_chat_sessions (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL,               -- user email / auth id
  title         TEXT NOT NULL DEFAULT 'New Chat',
  subject_id    INTEGER,
  subject_name  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id            SERIAL PRIMARY KEY,
  session_id    INTEGER NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
  sender        TEXT NOT NULL CHECK (sender IN ('user', 'ai')),
  content       TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_sessions_user ON ai_chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_session ON ai_chat_messages(session_id);
