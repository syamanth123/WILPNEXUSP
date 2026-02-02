import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class DoubtsService {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  async findAll() {
    const res = await this.pool.query(
      `
      SELECT
        d.uuid::text AS id,
        d.title,
        d.description,
        d.subject,
        d.topic,
        d.category,
        d.status,
        d.response_count,
        d.created_at,
        d.image_url,

        u.email AS author_id,
        u.name  AS author_name,
        u.avatar AS author_avatar,
        u.job_title AS author_job_title,
        u.industry AS author_industry,
        u.role AS author_role
      FROM doubts d
      LEFT JOIN users u ON u.email = d.author_email
      ORDER BY d.created_at DESC
      `,
    );

    return res.rows;
  }

  async create(data: any) {
    const {
      title,
      description,
      subject,
      topic,
      category,
      authorEmail,
      imageUrl,
    } = data;

    if (!authorEmail) throw new Error('authorEmail is required');

    // ✅ Ensure user exists (users.email is PK)
    const userRes = await this.pool.query(
      `SELECT email FROM users WHERE email = $1 LIMIT 1`,
      [authorEmail],
    );

    if (userRes.rowCount === 0) {
      throw new Error(`User not found: ${authorEmail}`);
    }

    const insertRes = await this.pool.query(
      `
      INSERT INTO doubts
        (title, description, subject, topic, category, status, author_email, response_count, created_at, image_url)
      VALUES
        ($1,$2,$3,$4,$5,'open',$6,0,NOW(),$7)
      RETURNING uuid::text AS id, title, description, subject, topic, category, status, response_count, created_at, image_url
      `,
      [title, description, subject, topic || null, category, authorEmail, imageUrl || null],
    );

    return insertRes.rows[0];
  }
}
