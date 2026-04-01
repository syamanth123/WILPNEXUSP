import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class FeedbackService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  // -----------------------------
  // General feedback
  // -----------------------------
  async createGeneral(dto: {
    userEmail?: string;
    category: string;
    content: string;
    rating: number;
  }) {
    if (!dto.category || !dto.content || !dto.rating) {
      throw new BadRequestException('Missing required fields');
    }

    const res = await this.db.query(
      `
      INSERT INTO feedback (user_email, category, content, rating)
      VALUES ($1, $2, $3, $4)
      RETURNING *;
      `,
      [dto.userEmail ?? null, dto.category, dto.content, dto.rating],
    );

    return res.rows[0];
  }

  async listGeneral(userEmail?: string) {
    if (userEmail) {
      const res = await this.db.query(
        `SELECT * FROM feedback WHERE user_email = $1 ORDER BY created_at DESC`,
        [userEmail],
      );
      return res.rows;
    }

    const res = await this.db.query(
      `SELECT * FROM feedback ORDER BY created_at DESC`,
    );
    return res.rows;
  }

  // -----------------------------
  // Response feedback
  // -----------------------------
  async createResponseFeedback(
    responseUuid: string,
    dto: { rating: number; comment?: string },
  ) {
    if (!dto.rating) {
      throw new BadRequestException('rating is required');
    }

    const res = await this.db.query(
      `
      INSERT INTO response_feedback (response_uuid, rating, comment)
      VALUES ($1, $2, $3)
      RETURNING *;
      `,
      [responseUuid, dto.rating, dto.comment ?? null],
    );

    return res.rows[0];
  }

  async listResponseFeedback(responseUuid: string) {
    const res = await this.db.query(
      `
      SELECT *
      FROM response_feedback
      WHERE response_uuid = $1
      ORDER BY created_at DESC;
      `,
      [responseUuid],
    );

    return res.rows;
  }
}
