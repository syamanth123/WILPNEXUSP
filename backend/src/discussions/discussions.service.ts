import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { Pool } from "pg";

@Injectable()
export class DiscussionsService implements OnModuleInit {
  constructor(@Inject("PG_POOL") private pool: Pool) {}

  /** Ensure file_urls, helpful_count, is_pinned columns + discussion_replies table exist */
  async onModuleInit() {
    try {
      await this.pool.query(`
        ALTER TABLE discussions ADD COLUMN IF NOT EXISTS file_urls TEXT;
        ALTER TABLE discussions ADD COLUMN IF NOT EXISTS helpful_count INT NOT NULL DEFAULT 0;
        ALTER TABLE discussions ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;
      `);
    } catch {
      // table may not exist yet – ignore
    }

    // Create discussion_replies table if it does not exist
    try {
      await this.pool.query(`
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
      `);

      // Auto-increment reply_count trigger
      await this.pool.query(`
        CREATE OR REPLACE FUNCTION trg_discussion_replies_after_insert() RETURNS trigger AS $$
        BEGIN
          UPDATE discussions
          SET reply_count = reply_count + 1, updated_at = now()
          WHERE id = NEW.discussion_id;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS discussion_replies_after_insert ON discussion_replies;
        CREATE TRIGGER discussion_replies_after_insert
        AFTER INSERT ON discussion_replies
        FOR EACH ROW
        EXECUTE FUNCTION trg_discussion_replies_after_insert();
      `);
    } catch (err) {
      console.warn("discussion_replies migration warning:", (err as any)?.message);
    }
  }

  async findAll(workspace?: string) {
    let sql = `SELECT * FROM discussions`;
    const params: any[] = [];

    if (workspace) {
      sql += ` WHERE workspace = $1`;
      params.push(workspace);
    }

    sql += ` ORDER BY is_pinned DESC, created_at DESC`;

    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  async findOne(id: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM discussions WHERE id = $1`,
      [id],
    );
    return rows[0] || null;
  }

  async create(body: {
    title: string;
    description: string;
    posted_by: string;
    workspace?: string;
    type?: string;
    topics?: string[];
    attachment?: string;
    file_urls?: string;
  }) {
    const { rows } = await this.pool.query(
      `INSERT INTO discussions (title, description, posted_by, workspace, type, topics, attachment, file_urls)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        body.title,
        body.description,
        body.posted_by,
        body.workspace || "mathematics",
        body.type || "Discussion",
        body.topics || [],
        body.attachment || null,
        body.file_urls || null,
      ],
    );
    return rows[0];
  }

  async updateHelpful(id: string, helpful_count: number) {
    const { rows } = await this.pool.query(
      `UPDATE discussions SET helpful_count = $2, updated_at = now() WHERE id = $1 RETURNING *`,
      [id, Math.max(0, helpful_count)],
    );
    return rows[0] || null;
  }

  async togglePin(id: string) {
    const { rows } = await this.pool.query(
      `UPDATE discussions SET is_pinned = NOT is_pinned, updated_at = now() WHERE id = $1 RETURNING *`,
      [id],
    );
    return rows[0] || null;
  }

  async remove(id: string) {
    const { rows } = await this.pool.query(
      `DELETE FROM discussions WHERE id = $1 RETURNING *`,
      [id],
    );
    return rows[0] || null;
  }

  // ─── Replies ───

  async findReplies(discussionId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM discussion_replies WHERE discussion_id = $1 ORDER BY created_at ASC`,
      [discussionId],
    );
    return rows;
  }

  async createReply(body: {
    discussion_id: string;
    posted_by: string;
    content: string;
    attachment?: string;
    file_urls?: string;
  }) {
    const { rows } = await this.pool.query(
      `INSERT INTO discussion_replies (discussion_id, posted_by, content, attachment, file_urls)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        body.discussion_id,
        body.posted_by,
        body.content,
        body.attachment || null,
        body.file_urls || null,
      ],
    );
    return rows[0];
  }

  async updateReplyHelpful(replyId: string, helpful_count: number) {
    const { rows } = await this.pool.query(
      `UPDATE discussion_replies SET helpful_count = $2, updated_at = now() WHERE id = $1 RETURNING *`,
      [replyId, Math.max(0, helpful_count)],
    );
    return rows[0] || null;
  }
}
