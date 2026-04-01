import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { Pool } from "pg";

type UpsertFromSSOInput = {
  email: string;
  name: string;
  avatar?: string | null;
  role?: string;
};

const STAFF_ROLES = ["faculty", "ta", "mentor", "admin", "moderator"] as const;

function isStaff(role: string) {
  return STAFF_ROLES.includes(String(role || "").toLowerCase() as any);
}

@Injectable()
export class UsersService {
  constructor(@Inject("PG_POOL") private readonly pool: Pool) {}

  async findByEmail(email: string) {
    const e = String(email || "").toLowerCase().trim();
    if (!e) return null;

    const result = await this.pool.query(
      `
      SELECT
        email AS id,
        email,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      FROM users
      WHERE LOWER(email) = LOWER($1)
      LIMIT 1
      `,
      [e],
    );

    return result.rows[0] || null;
  }

  async upsertFromSSO(input: UpsertFromSSOInput) {
    const email = String(input.email || "").toLowerCase().trim();
    if (!email) throw new BadRequestException("email is required");

    const name = String(input.name || "").trim() || email;

    const domainRole =
      email.endsWith("@bits-pilani.ac.in") || email.endsWith("@wilp.bits-pilani.ac.in")
        ? "faculty"
        : "student";

    // ✅ Admin override via env (comma-separated emails)
    const adminEmails = String(process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const isAdmin = adminEmails.includes(email);

    const incomingRole = String(input.role || (isAdmin ? 'admin' : domainRole)).toLowerCase().trim();
    const avatar = input.avatar ?? null;

    /**
     * ✅ Insert role on first time.
     * ✅ On conflict: do NOT downgrade staff/admin to student.
     */
    const res = await this.pool.query(
      `
      INSERT INTO users (email, name, avatar, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (email)
      DO UPDATE SET
        name = EXCLUDED.name,
        avatar = COALESCE(EXCLUDED.avatar, users.avatar),
        role = CASE
          WHEN LOWER(users.role) IN ('faculty','ta','mentor','admin','moderator') THEN users.role
          ELSE EXCLUDED.role
        END
      RETURNING
        email AS id,
        email,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      `,
      [email, name, avatar, incomingRole],
    );

    return res.rows[0];
  }

  async getStats(email: string) {
    const e = String(email || "").toLowerCase().trim();
    if (!e) throw new BadRequestException("email is required");

    const userRes = await this.pool.query(
      `SELECT role FROM users WHERE LOWER(email)=LOWER($1) LIMIT 1`,
      [e],
    );

    const role = String(userRes.rows[0]?.role || "student").toLowerCase();
    const staff = isStaff(role);

    const doubtsAskedRes = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM doubts WHERE LOWER(author_email) = LOWER($1)`,
      [e],
    );

    const responsesRes = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM responses WHERE LOWER(responser_email) = LOWER($1)`,
      [e],
    );

    let resolvedCount = 0;

    if (!staff) {
      const resolvedRes = await this.pool.query(
        `SELECT COUNT(*)::int AS count FROM doubts WHERE LOWER(author_email) = LOWER($1) AND LOWER(status) = 'resolved'`,
        [e],
      );
      resolvedCount = resolvedRes.rows[0]?.count ?? 0;
    } else {
      const resolvedByMe = await this.pool.query(
        `
        SELECT COUNT(DISTINCT doubt_uuid)::int AS count
        FROM responses
        WHERE LOWER(responser_email)=LOWER($1)
          AND COALESCE(is_resolved,false)=true
        `,
        [e],
      );
      resolvedCount = resolvedByMe.rows[0]?.count ?? 0;
    }

    return {
      doubtsAsked: doubtsAskedRes.rows[0]?.count ?? 0,
      resolved: resolvedCount,
      responses: responsesRes.rows[0]?.count ?? 0,
    };
  }

  async getDoubtsByUser(email: string) {
  const e = String(email || "").toLowerCase().trim();
  if (!e) throw new BadRequestException("email is required");

  const res = await this.pool.query(
    `
    SELECT
      d.uuid::text AS id,
      d.title,
      d.description,
      COALESCE(s.name, '') AS subject,
      d.topic,
      d.category,
      d.status,
      COALESCE(d.response_count, 0) AS "responseCount",
      d.created_at AS "timestamp",
      d.image_url AS "imageUrl",
      json_build_object(
        'name', u.name,
        'avatar', COALESCE(u.avatar, SUBSTRING(u.name FROM 1 FOR 1)),
        'jobTitle', u.job_title,
        'industry', u.industry
      ) AS author
    FROM doubts d
    LEFT JOIN subjects s ON s.id = d.subject_id
    LEFT JOIN users u ON LOWER(u.email) = LOWER(d.author_email)
    WHERE LOWER(d.author_email) = LOWER($1)
    ORDER BY d.created_at DESC
    `,
    [e],
  );

  return res.rows;
}

  async getResolvedDoubtsByFaculty(email: string) {
    const e = String(email || "").toLowerCase().trim();
    if (!e) throw new BadRequestException("email is required");

    const res = await this.pool.query(
      `
      SELECT DISTINCT ON (d.uuid)
        d.uuid::text AS id,
        d.title,
        d.description,
        COALESCE(s.name, '') AS subject,
        d.topic,
        d.category,
        d.status,
        COALESCE(d.response_count, 0) AS "responseCount",
        d.created_at AS "timestamp",
        d.image_url AS "imageUrl",
        json_build_object(
          'name', u.name,
          'avatar', COALESCE(u.avatar, SUBSTRING(u.name FROM 1 FOR 1)),
          'jobTitle', u.job_title,
          'industry', u.industry
        ) AS author
      FROM doubts d
      INNER JOIN responses r ON r.doubt_uuid = d.uuid
      LEFT JOIN subjects s ON s.id = d.subject_id
      LEFT JOIN users u ON LOWER(u.email) = LOWER(d.author_email)
      WHERE LOWER(r.responser_email) = LOWER($1)
        AND (
          LOWER(d.status) = 'resolved'
          OR COALESCE(r.is_resolved, false) = true
        )
      ORDER BY d.uuid, d.created_at DESC
      `,
      [e],
    );

    return res.rows;
  }

  async getResponsesByUser(email: string) {
    const e = String(email || "").toLowerCase().trim();

    const res = await this.pool.query(
      `
      SELECT
        r.uuid::text AS id,
        r.doubt_uuid::text AS "doubtId",
        r.content,
        r.created_at AS "timestamp",
        COALESCE(r.likes, 0) AS likes,
        COALESCE(r.helpful_count, 0) AS "helpfulCount",
        COALESCE(r.is_resolved, false) AS "isResolved",
        COALESCE(r.is_faculty_verified, false) AS "isFacultyVerified"
      FROM responses r
      WHERE LOWER(r.responser_email) = LOWER($1)
      ORDER BY r.created_at DESC
      `,
      [e],
    );

    return res.rows;
  }

  async updateUser(email: string, body: any) {
    const e = String(email || "").toLowerCase().trim();

    // ✅ Only update fields that were actually provided
    const name = body?.name != null ? String(body.name).trim() : "";
    const jobTitle = body?.jobTitle != null || body?.job_title != null ? String(body?.jobTitle || body?.job_title || "").trim() : "";
    const industry = body?.industry != null ? String(body.industry).trim() : "";
    const avatar = body?.avatar != null ? String(body.avatar).trim() : "";

    const res = await this.pool.query(
      `
      UPDATE users
      SET
        name = COALESCE(NULLIF($2, ''), name),
        job_title = COALESCE(NULLIF($3, ''), job_title),
        industry = COALESCE(NULLIF($4, ''), industry),
        avatar = COALESCE(NULLIF($5, ''), avatar)
      WHERE LOWER(email) = LOWER($1)
      RETURNING
        email AS id,
        email,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      `,
      [e, name, jobTitle, industry, avatar],
    );

    return res.rows[0] || null;
  }
}