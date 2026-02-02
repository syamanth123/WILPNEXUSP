import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class FeedbackService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  async create(dto: { userEmail?: string; category: string; content: string; rating: number }) {
    const result = await this.db.query(
      `
      INSERT INTO feedback (user_email, category, content, rating)
      VALUES ($1,$2,$3,$4)
      RETURNING *;
      `,
      [dto.userEmail ?? null, dto.category, dto.content, dto.rating],
    );
    return result.rows[0];
  }

  async list(userEmail?: string) {
    if (userEmail) {
      const result = await this.db.query(
        `SELECT * FROM feedback WHERE user_email=$1 ORDER BY created_at DESC`,
        [userEmail],
      );
      return result.rows;
    }
    const result = await this.db.query(`SELECT * FROM feedback ORDER BY created_at DESC`);
    return result.rows;
  }
}
