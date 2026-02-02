import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

type UpsertFromSSOInput = {
  email: string;
  name: string;
  avatar?: string | null;
  role?: string; // optional override
};

@Injectable()
export class UsersService {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  /**
   * Return user in frontend shape:
   * { id, name, avatar, jobTitle, industry, role }
   */
  async findByEmail(email: string) {
    const result = await this.pool.query(
      `
      SELECT
        email AS id,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      FROM users
      WHERE email = $1
      LIMIT 1
      `,
      [email],
    );

    return result.rows[0] || null;
  }

  /**
   * SSO upsert:
   * - Inserts user if not exists
   * - Updates name/avatar if exists
   * - Sets role (default student, or based on email domain rule)
   */
  async upsertFromSSO(input: UpsertFromSSOInput) {
    const email = (input.email || '').toLowerCase().trim();
    const name = (input.name || '').trim() || email;

    // ✅ Phase-1 role mapping (edit domain rule as needed)
    const domainRole =
      email.endsWith('@bits-pilani.ac.in') || email.endsWith('@wilp.bits-pilani.ac.in')
        ? 'faculty'
        : 'student';

    const role = (input.role || domainRole).toLowerCase();
    const avatar = input.avatar ?? null;

    const res = await this.pool.query(
      `
      INSERT INTO users (email, name, avatar, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (email)
      DO UPDATE SET
        name = EXCLUDED.name,
        avatar = COALESCE(EXCLUDED.avatar, users.avatar),
        role = COALESCE(EXCLUDED.role, users.role)
      RETURNING
        email AS id,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      `,
      [email, name, avatar, role],
    );

    return res.rows[0];
  }

  /**
   * Profile stats (you already had this)
   */
  async getStats(email: string) {
    const doubtsAsked = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM doubts WHERE author_email = $1`,
      [email],
    );

    const resolved = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM doubts WHERE author_email = $1 AND status = 'resolved'`,
      [email],
    );

    const responses = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM responses WHERE responder_email = $1`,
      [email],
    );

    return {
      doubtsAsked: doubtsAsked.rows[0].count,
      resolved: resolved.rows[0].count,
      responses: responses.rows[0].count,
    };
  }

  /**
   * Phase-1: For Profile page
   * GET /users/:email/doubts
   */
  async getDoubtsByUser(email: string) {
    const res = await this.pool.query(
      `
      SELECT
        d.uuid AS id,
        d.title,
        d.description,
        d.subject,
        d.topic,
        d.category,
        d.status,
        d.response_count AS "responseCount",
        d.created_at AS "timestamp",
        d.image_url AS "imageUrl",
        json_build_object(
          'id', u.email,
          'name', u.name,
          'avatar', COALESCE(u.avatar, SUBSTRING(u.name FROM 1 FOR 1)),
          'jobTitle', u.job_title,
          'industry', u.industry,
          'role', u.role
        ) AS author
      FROM doubts d
      LEFT JOIN users u ON u.email = d.author_email
      WHERE d.author_email = $1
      ORDER BY d.created_at DESC
      `,
      [email],
    );

    return res.rows;
  }

  /**
   * Phase-1: For Profile page
   * GET /users/:email/responses
   */
  async getResponsesByUser(email: string) {
    const res = await this.pool.query(
      `
      SELECT
        r.id,
        r.doubt_id AS "doubtId",
        r.content,
        r.created_at AS "timestamp",
        0 AS likes,
        0 AS "helpfulCount",
        false AS "isLiked",
        false AS "isHelpfulClicked",
        false AS "isResolved",
        false AS "isFacultyVerified",
        json_build_object(
          'id', u.email,
          'name', u.name,
          'avatar', COALESCE(u.avatar, SUBSTRING(u.name FROM 1 FOR 1)),
          'jobTitle', u.job_title,
          'industry', u.industry,
          'role', u.role
        ) AS author
      FROM responses r
      LEFT JOIN users u ON u.email = r.responder_email
      WHERE r.responder_email = $1
      ORDER BY r.created_at DESC
      `,
      [email],
    );

    return res.rows;
  }

  /**
   * PATCH /users/:email (Edit Profile)
   */
  async updateUser(email: string, body: any) {
    const name = (body?.name || '').trim();
    const jobTitle = (body?.job_title || body?.jobTitle || '').trim();
    const industry = (body?.industry || '').trim();
    const avatar = (body?.avatar || '').trim();

    const res = await this.pool.query(
      `
      UPDATE users
      SET
        name = COALESCE(NULLIF($2, ''), name),
        job_title = COALESCE(NULLIF($3, ''), job_title),
        industry = COALESCE(NULLIF($4, ''), industry),
        avatar = COALESCE(NULLIF($5, ''), avatar)
      WHERE email = $1
      RETURNING
        email AS id,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      `,
      [email, name, jobTitle, industry, avatar],
    );

    return res.rows[0] || null;
  }
}
