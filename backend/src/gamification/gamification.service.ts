import { Inject, Injectable, Optional } from '@nestjs/common';
import { Pool } from 'pg';
import { EventsGateway } from '../events/events.gateway';

/** XP rewards per action */
const XP_TABLE: Record<string, number> = {
  ask_doubt: 10,
  answer_doubt: 15,
  verify_answer: 5,
  resolve_doubt: 20,
  complete_quiz: 25,
  join_group: 5,
  daily_login: 5,
  first_faq: 30,
  start_discussion: 10,
  post_reply: 8,
};

/** Level thresholds */
function calcLevel(xp: number): number {
  if (xp >= 2000) return 10;
  if (xp >= 1500) return 9;
  if (xp >= 1100) return 8;
  if (xp >= 800) return 7;
  if (xp >= 600) return 6;
  if (xp >= 400) return 5;
  if (xp >= 250) return 4;
  if (xp >= 150) return 3;
  if (xp >= 50) return 2;
  return 1;
}

@Injectable()
export class GamificationService {
  constructor(
    @Inject('PG_POOL') private readonly db: Pool,
    @Optional() private readonly events?: EventsGateway,
  ) {}

  async ensureTables() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS user_xp (
        user_email  VARCHAR(200) PRIMARY KEY,
        total_xp    INT DEFAULT 0,
        level       INT DEFAULT 1,
        streak_days INT DEFAULT 0,
        last_active DATE DEFAULT CURRENT_DATE,
        updated_at  TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS xp_events (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_email  VARCHAR(200) NOT NULL,
        action      VARCHAR(100) NOT NULL,
        xp_earned   INT NOT NULL DEFAULT 0,
        metadata    JSONB DEFAULT '{}',
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS badges (
        id          VARCHAR(100) PRIMARY KEY,
        name        VARCHAR(200) NOT NULL,
        description TEXT DEFAULT '',
        icon        VARCHAR(100) DEFAULT '🏆',
        category    VARCHAR(100) DEFAULT 'general',
        xp_required INT DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS user_badges (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_email  VARCHAR(200) NOT NULL,
        badge_id    VARCHAR(100) NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
        earned_at   TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_email, badge_id)
      );
    `);

    // Seed badges
    await this.db.query(`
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
    `);
  }

  async onModuleInit() {
    await this.ensureTables();
  }

  /** Award XP for an action */
  async awardXP(userEmail: string, action: string, metadata: Record<string, any> = {}) {
    const email = userEmail.toLowerCase().trim();
    const xp = XP_TABLE[action] || 0;
    if (xp === 0) return { xp_earned: 0 };

    // Upsert user_xp + update streak
    await this.db.query(
      `INSERT INTO user_xp (user_email, total_xp, level, streak_days, last_active)
       VALUES ($1, $2, 1, 1, CURRENT_DATE)
       ON CONFLICT (user_email) DO UPDATE SET
         total_xp = user_xp.total_xp + $2,
         level = CASE
           WHEN user_xp.total_xp + $2 >= 2000 THEN 10
           WHEN user_xp.total_xp + $2 >= 1500 THEN 9
           WHEN user_xp.total_xp + $2 >= 1100 THEN 8
           WHEN user_xp.total_xp + $2 >= 800  THEN 7
           WHEN user_xp.total_xp + $2 >= 600  THEN 6
           WHEN user_xp.total_xp + $2 >= 400  THEN 5
           WHEN user_xp.total_xp + $2 >= 250  THEN 4
           WHEN user_xp.total_xp + $2 >= 150  THEN 3
           WHEN user_xp.total_xp + $2 >= 50   THEN 2
           ELSE 1
         END,
         streak_days = CASE
           WHEN user_xp.last_active = CURRENT_DATE - INTERVAL '1 day' THEN user_xp.streak_days + 1
           WHEN user_xp.last_active = CURRENT_DATE THEN user_xp.streak_days
           ELSE 1
         END,
         last_active = CURRENT_DATE,
         updated_at = NOW()`,
      [email, xp],
    );

    // Log event
    await this.db.query(
      `INSERT INTO xp_events (user_email, action, xp_earned, metadata) VALUES ($1, $2, $3, $4)`,
      [email, action, xp, JSON.stringify(metadata)],
    );

    // Emit real-time XP notification
    this.events?.notifyXPEarned(email, { xp_earned: xp, action });

    // Check and award badges
    await this.checkBadges(email, action);

    return { xp_earned: xp, action };
  }

  /** Check & auto-award applicable badges */
  private async checkBadges(email: string, action: string) {
    const xpRow = await this.db.query(`SELECT total_xp, streak_days FROM user_xp WHERE user_email = $1`, [email]);
    if (xpRow.rowCount === 0) return;

    const { total_xp, streak_days } = xpRow.rows[0];
    const badgesToAward: string[] = [];

    // XP milestones
    if (total_xp >= 100) badgesToAward.push('xp_100');
    if (total_xp >= 500) badgesToAward.push('xp_500');
    if (total_xp >= 1000) badgesToAward.push('xp_1000');

    // Streak milestones
    if (streak_days >= 7) badgesToAward.push('streak_7');
    if (streak_days >= 30) badgesToAward.push('streak_30');

    // Action-based badges
    if (action === 'ask_doubt') {
      const c = await this.db.query(`SELECT COUNT(*) FROM xp_events WHERE user_email=$1 AND action='ask_doubt'`, [email]);
      if (+c.rows[0].count >= 1) badgesToAward.push('first_doubt');
    }

    if (action === 'answer_doubt') {
      const c = await this.db.query(`SELECT COUNT(*) FROM xp_events WHERE user_email=$1 AND action='answer_doubt'`, [email]);
      const cnt = +c.rows[0].count;
      if (cnt >= 1) badgesToAward.push('first_answer');
      if (cnt >= 10) badgesToAward.push('ten_answers');
      if (cnt >= 50) badgesToAward.push('fifty_answers');
    }

    if (action === 'complete_quiz') {
      const c = await this.db.query(`SELECT COUNT(*) FROM xp_events WHERE user_email=$1 AND action='complete_quiz'`, [email]);
      if (+c.rows[0].count >= 10) badgesToAward.push('quiz_master');
    }

    // Award each badge and notify on new unlocks
    for (const badgeId of badgesToAward) {
      const result = await this.db.query(
        `INSERT INTO user_badges (user_email, badge_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING badge_id`,
        [email, badgeId],
      );
      // Only notify if badge was actually newly inserted
      if (result.rowCount && result.rowCount > 0) {
        const badge = await this.db.query(`SELECT * FROM badges WHERE id = $1`, [badgeId]);
        if (badge.rows[0]) {
          this.events?.notifyBadgeUnlocked(email, badge.rows[0]);
        }
      }
    }
  }

  /** Get user's XP profile */
  async getProfile(userEmail: string) {
    const email = userEmail.toLowerCase().trim();

    // Ensure row exists
    await this.db.query(
      `INSERT INTO user_xp (user_email) VALUES ($1) ON CONFLICT DO NOTHING`,
      [email],
    );

    const xp = await this.db.query(`SELECT * FROM user_xp WHERE user_email = $1`, [email]);
    const badges = await this.db.query(
      `SELECT ub.earned_at, b.* FROM user_badges ub JOIN badges b ON b.id = ub.badge_id WHERE ub.user_email = $1 ORDER BY ub.earned_at DESC`,
      [email],
    );
    const recentXp = await this.db.query(
      `SELECT * FROM xp_events WHERE user_email = $1 ORDER BY created_at DESC LIMIT 20`,
      [email],
    );

    const profile = xp.rows[0];
    const nextLvlXp = this.xpForNextLevel(profile.level);

    return {
      ...profile,
      badges: badges.rows,
      recent_xp: recentXp.rows,
      next_level_xp: nextLvlXp,
      xp_progress: nextLvlXp > 0 ? Math.min(100, Math.round((profile.total_xp / nextLvlXp) * 100)) : 100,
    };
  }

  private xpForNextLevel(currentLevel: number): number {
    const thresholds = [0, 50, 150, 250, 400, 600, 800, 1100, 1500, 2000, 999999];
    return thresholds[currentLevel] || 999999;
  }

  /** Leaderboard: top users by XP (students only — excludes faculty, admin, ta, mentor) */
  async leaderboard(limit = 20) {
    const res = await this.db.query(
      `SELECT ux.user_email, ux.total_xp, ux.level, ux.streak_days,
              u.name AS user_name, u.avatar AS user_avatar, u.role AS user_role
       FROM user_xp ux
       LEFT JOIN users u ON LOWER(u.email) = LOWER(ux.user_email)
       WHERE COALESCE(LOWER(u.role), 'student') NOT IN ('faculty', 'admin', 'ta', 'mentor', 'moderator')
       ORDER BY ux.total_xp DESC
       LIMIT $1`,
      [Math.min(limit, 100)],
    );
    return res.rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }

  /** All available badges */
  async allBadges() {
    const res = await this.db.query(`SELECT * FROM badges ORDER BY category, xp_required`);
    return res.rows;
  }

  /** Record daily login (call from auth flow) */
  async recordDailyLogin(userEmail: string) {
    const email = userEmail.toLowerCase().trim();
    // Check if we already logged today
    const existing = await this.db.query(
      `SELECT 1 FROM xp_events WHERE user_email = $1 AND action = 'daily_login' AND created_at::date = CURRENT_DATE`,
      [email],
    );
    if (existing.rowCount === 0) {
      await this.awardXP(email, 'daily_login');
    }
  }
}
