import { Inject, Injectable } from "@nestjs/common";
import { Pool } from "pg";

@Injectable()
export class CommunityMessagesService {
  constructor(@Inject("PG_POOL") private pool: Pool) {}

  async findByDoubt(doubtId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM community_messages
       WHERE doubt_id = $1
       ORDER BY created_at ASC`,
      [doubtId],
    );
    return rows;
  }

  async create(
    doubtId: string,
    body: {
      sender_name: string;
      sender_avatar: string;
      sender_avatar_url?: string | null;
      sender_role: string;
      content: string;
      reply_to_id?: string | null;
    },
  ) {
    const { rows } = await this.pool.query(
      `INSERT INTO community_messages
         (doubt_id, sender_name, sender_avatar, sender_avatar_url, sender_role, content, reply_to_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        doubtId,
        body.sender_name,
        body.sender_avatar,
        body.sender_avatar_url || null,
        body.sender_role,
        body.content,
        body.reply_to_id || null,
      ],
    );
    return rows[0];
  }
}
