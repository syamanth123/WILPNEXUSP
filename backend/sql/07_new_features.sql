-- ============================================================
-- 07_new_features.sql
-- Study Groups, Gamification (XP/Badges/Leaderboard), Bookmarks
-- ============================================================

-- ===================== STUDY GROUPS ========================

CREATE TABLE IF NOT EXISTS study_groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(200)  NOT NULL,
  description TEXT          DEFAULT '',
  subject     VARCHAR(200)  DEFAULT '',
  workspace   VARCHAR(100)  DEFAULT 'mathematics',
  topics      TEXT[]        DEFAULT '{}',
  max_members INT           DEFAULT 50,
  is_public   BOOLEAN       DEFAULT TRUE,
  created_by  VARCHAR(200)  NOT NULL,
  created_at  TIMESTAMPTZ   DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS study_group_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id   UUID         NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_email VARCHAR(200) NOT NULL,
  user_name  VARCHAR(200) DEFAULT '',
  role       VARCHAR(50)  DEFAULT 'member',   -- 'owner' | 'admin' | 'member'
  joined_at  TIMESTAMPTZ  DEFAULT NOW(),
  UNIQUE(group_id, user_email)
);

CREATE TABLE IF NOT EXISTS study_group_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id   UUID         NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  sender_email VARCHAR(200) NOT NULL,
  sender_name  VARCHAR(200) DEFAULT '',
  content    TEXT         NOT NULL,
  created_at TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sgm_group   ON study_group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_sgm_email   ON study_group_members(user_email);
CREATE INDEX IF NOT EXISTS idx_sgmsg_group ON study_group_messages(group_id);

-- ===================== GAMIFICATION ========================

CREATE TABLE IF NOT EXISTS user_xp (
  user_email  VARCHAR(200) PRIMARY KEY,
  total_xp    INT          DEFAULT 0,
  level       INT          DEFAULT 1,
  streak_days INT          DEFAULT 0,
  last_active DATE         DEFAULT CURRENT_DATE,
  updated_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS xp_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email  VARCHAR(200) NOT NULL,
  action      VARCHAR(100) NOT NULL,  -- 'ask_doubt','answer_doubt','verify_answer','resolve_doubt','complete_quiz','join_group','daily_login','first_faq'
  xp_earned   INT          NOT NULL DEFAULT 0,
  metadata    JSONB        DEFAULT '{}',
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS badges (
  id          VARCHAR(100) PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  description TEXT         DEFAULT '',
  icon        VARCHAR(100) DEFAULT '🏆',
  category    VARCHAR(100) DEFAULT 'general',  -- 'general','helping','learning','social','streak'
  xp_required INT          DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_badges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email  VARCHAR(200)  NOT NULL,
  badge_id    VARCHAR(100)  NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  earned_at   TIMESTAMPTZ   DEFAULT NOW(),
  UNIQUE(user_email, badge_id)
);

CREATE INDEX IF NOT EXISTS idx_xp_events_user ON xp_events(user_email);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_email);

-- Seed default badges
INSERT INTO badges (id, name, description, icon, category, xp_required) VALUES
  ('first_doubt',      'Curious Mind',        'Asked your first doubt',                    '❓', 'learning',  0),
  ('first_answer',     'Helpful Hand',        'Answered your first doubt',                 '🤝', 'helping',   0),
  ('ten_answers',      'Knowledge Sharer',    'Answered 10 doubts',                        '📚', 'helping',   0),
  ('fifty_answers',    'Mentor Elite',        'Answered 50 doubts',                        '🎓', 'helping',   0),
  ('first_resolve',    'Problem Solver',      'Got your first doubt resolved',             '✅', 'learning',  0),
  ('quiz_master',      'Quiz Master',         'Completed 10 quizzes',                      '🧠', 'learning',  0),
  ('streak_7',         'Week Warrior',        '7-day activity streak',                     '🔥', 'streak',    0),
  ('streak_30',        'Monthly Champion',    '30-day activity streak',                    '💎', 'streak',    0),
  ('xp_100',           'Rising Star',         'Earned 100 XP',                             '⭐', 'general',   100),
  ('xp_500',           'Power Learner',       'Earned 500 XP',                             '🌟', 'general',   500),
  ('xp_1000',          'WILP Legend',         'Earned 1000 XP',                            '👑', 'general',   1000),
  ('group_creator',    'Community Builder',   'Created a study group',                     '🏗️', 'social',    0),
  ('first_discussion', 'Conversation Starter','Started your first discussion',             '💬', 'social',    0),
  ('faq_contributor',  'FAQ Hero',            'Had a doubt marked as FAQ',                 '📌', 'learning',  0),
  ('verified_answer',  'Verified Expert',     'Got an answer verified by faculty',         '🏅', 'helping',   0)
ON CONFLICT (id) DO NOTHING;

-- ===================== BOOKMARKS ==========================

CREATE TABLE IF NOT EXISTS bookmarks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email  VARCHAR(200) NOT NULL,
  target_type VARCHAR(50)  NOT NULL,  -- 'doubt' | 'discussion' | 'knowledge_base'
  target_id   VARCHAR(200) NOT NULL,
  note        TEXT         DEFAULT '',
  created_at  TIMESTAMPTZ  DEFAULT NOW(),
  UNIQUE(user_email, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_email);
CREATE INDEX IF NOT EXISTS idx_bookmarks_target ON bookmarks(target_type, target_id);
