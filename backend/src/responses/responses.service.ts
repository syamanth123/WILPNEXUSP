import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { CreateResponseDto } from './dto/create-response.dto';

@Injectable()
export class ResponsesService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  async getResponsesForDoubt(doubtUuid: string) {
    const doubt = await this.db.query('SELECT uuid FROM doubts WHERE uuid = $1', [doubtUuid]);
    if (doubt.rowCount === 0) throw new NotFoundException('Doubt not found');

    const result = await this.db.query(
      `
      SELECT
        r.uuid AS id,
        r.doubt_uuid AS doubt_id,
        r.content,
        r.created_at,

        u.email AS author_id,
        u.name AS author_name,
        u.avatar AS author_avatar,
        u.job_title AS author_job_title,
        u.industry AS author_industry,
        u.role AS author_role
      FROM responses r
      JOIN users u ON r.responser_email = u.email
      WHERE r.doubt_uuid = $1
      ORDER BY r.created_at ASC
      `,
      [doubtUuid],
    );

    return result.rows;
  }

  async createResponseForDoubt(doubtUuid: string, dto: CreateResponseDto) {
    const doubt = await this.db.query('SELECT uuid FROM doubts WHERE uuid = $1', [doubtUuid]);
    if (doubt.rowCount === 0) throw new NotFoundException('Doubt not found');

    const inserted = await this.db.query(
      `
      INSERT INTO responses (doubt_uuid, content, responser_email)
      VALUES ($1, $2, $3)
      RETURNING uuid, doubt_uuid, content, created_at, responser_email;
      `,
      [doubtUuid, dto.content, dto.responserEmail],
    );

    const row = inserted.rows[0];

    const withAuthor = await this.db.query(
      `
      SELECT
        $1::uuid AS id,
        $2::uuid AS doubt_id,
        $3::text AS content,
        $4::timestamptz AS created_at,

        u.email AS author_id,
        u.name AS author_name,
        u.avatar AS author_avatar,
        u.job_title AS author_job_title,
        u.industry AS author_industry,
        u.role AS author_role
      FROM users u
      WHERE u.email = $5
      `,
      [row.uuid, row.doubt_uuid, row.content, row.created_at, row.responser_email],
    );

    return withAuthor.rows[0];
  }
}
