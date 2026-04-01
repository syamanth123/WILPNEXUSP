import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class BookmarksService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  async ensureTables() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS bookmarks (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_email  VARCHAR(200) NOT NULL,
        target_type VARCHAR(50)  NOT NULL,
        target_id   VARCHAR(200) NOT NULL,
        note        TEXT DEFAULT '',
        created_at  TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_email, target_type, target_id)
      );
      CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_email);
    `);
  }

  async onModuleInit() {
    await this.ensureTables();
  }

  /** List user's bookmarks (optionally filter by type) */
  async list(userEmail: string, targetType?: string) {
    const email = userEmail.toLowerCase().trim();
    const conditions = [`b.user_email = $1`];
    const params: any[] = [email];

    if (targetType) {
      conditions.push(`b.target_type = $2`);
      params.push(targetType);
    }

    const res = await this.db.query(
      `SELECT b.*,
        CASE
          WHEN b.target_type = 'doubt' THEN (SELECT d.title FROM doubts d WHERE d.uuid::text = b.target_id LIMIT 1)
          WHEN b.target_type = 'discussion' THEN (SELECT disc.title FROM discussions disc WHERE disc.id::text = b.target_id LIMIT 1)
          WHEN b.target_type = 'knowledge_base' THEN (SELECT kb.title FROM knowledge_base kb WHERE kb.id::text = b.target_id LIMIT 1)
          ELSE NULL
        END AS target_title,
        CASE
          WHEN b.target_type = 'doubt' THEN (SELECT d.status FROM doubts d WHERE d.uuid::text = b.target_id LIMIT 1)
          ELSE NULL
        END AS target_status
       FROM bookmarks b
       WHERE ${conditions.join(' AND ')}
       ORDER BY b.created_at DESC`,
      params,
    );

    return res.rows;
  }

  /** Toggle bookmark (add or remove) */
  async toggle(userEmail: string, targetType: string, targetId: string, note?: string) {
    const email = userEmail.toLowerCase().trim();

    if (!['doubt', 'discussion', 'knowledge_base'].includes(targetType)) {
      throw new BadRequestException('target_type must be doubt, discussion, or knowledge_base');
    }

    // Check if already bookmarked
    const existing = await this.db.query(
      `SELECT id FROM bookmarks WHERE user_email = $1 AND target_type = $2 AND target_id = $3`,
      [email, targetType, targetId],
    );

    if (existing.rowCount > 0) {
      // Remove bookmark
      await this.db.query(`DELETE FROM bookmarks WHERE id = $1`, [existing.rows[0].id]);
      return { bookmarked: false, message: 'Bookmark removed' };
    }

    // Add bookmark
    await this.db.query(
      `INSERT INTO bookmarks (user_email, target_type, target_id, note) VALUES ($1, $2, $3, $4)`,
      [email, targetType, targetId, note || ''],
    );
    return { bookmarked: true, message: 'Bookmarked' };
  }

  /** Check if a target is bookmarked by user */
  async isBookmarked(userEmail: string, targetType: string, targetId: string) {
    const res = await this.db.query(
      `SELECT 1 FROM bookmarks WHERE user_email = $1 AND target_type = $2 AND target_id = $3`,
      [userEmail.toLowerCase().trim(), targetType, targetId],
    );
    return { bookmarked: (res.rowCount ?? 0) > 0 };
  }

  /** Remove a bookmark by id */
  async remove(userEmail: string, bookmarkId: string) {
    await this.db.query(
      `DELETE FROM bookmarks WHERE id = $1 AND user_email = $2`,
      [bookmarkId, userEmail.toLowerCase().trim()],
    );
    return { ok: true };
  }

  /** Get bookmark counts for a user */
  async counts(userEmail: string) {
    const res = await this.db.query(
      `SELECT target_type, COUNT(*)::int AS count FROM bookmarks WHERE user_email = $1 GROUP BY target_type`,
      [userEmail.toLowerCase().trim()],
    );
    const counts: Record<string, number> = { doubt: 0, discussion: 0, knowledge_base: 0 };
    for (const row of res.rows) counts[row.target_type] = row.count;
    return counts;
  }
}
