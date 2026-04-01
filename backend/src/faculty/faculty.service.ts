import { Inject, Injectable, BadRequestException } from "@nestjs/common";
import { Pool } from "pg";

@Injectable()
export class FacultyService {
  constructor(@Inject("PG_POOL") private readonly pool: Pool) {}

  async stats(emailRaw: string) {
    const email = String(emailRaw || "").toLowerCase().trim();
    if (!email) {
      return { doubtsAsked: 0, responsesGiven: 0, resolvedByMe: 0 };
    }

    // ✅ Doubts created by this faculty
    const doubtsAskedRes = await this.pool.query(
      `SELECT COUNT(*)::int AS c
       FROM doubts
       WHERE LOWER(author_email) = LOWER($1)`,
      [email],
    );

    // ✅ Responses given by this faculty (FIXED COLUMN NAME)
    const responsesGivenRes = await this.pool.query(
      `SELECT COUNT(*)::int AS c
       FROM responses
       WHERE LOWER(responser_email) = LOWER($1)`,
      [email],
    );

    // ✅ Resolved by this faculty (FIXED COLUMN NAME)
    const resolvedByMeRes = await this.pool.query(
      `SELECT COUNT(*)::int AS c
       FROM responses
       WHERE LOWER(responser_email) = LOWER($1)
         AND COALESCE(is_resolved,false) = true`,
      [email],
    );

    return {
      doubtsAsked: doubtsAskedRes.rows[0]?.c ?? 0,
      responsesGiven: responsesGivenRes.rows[0]?.c ?? 0,
      resolvedByMe: resolvedByMeRes.rows[0]?.c ?? 0,
    };
  }

  async activities(emailRaw: string, limit: number) {
    const email = String(emailRaw || "").toLowerCase().trim();
    const lim = Math.max(1, Math.min(Number(limit) || 5, 50));

    // Try dedicated faculty_activities table first, fall back to responses
    try {
      if (!email) {
        const res = await this.pool.query(
          `
          SELECT
            id::text AS id,
            faculty_id,
            action_type,
            doubt_title,
            doubt_id,
            created_at
          FROM faculty_activities
          ORDER BY created_at DESC
          LIMIT $1
          `,
          [lim],
        );
        if (res.rowCount > 0) return res.rows;
      } else {
        const res = await this.pool.query(
          `
          SELECT
            id::text AS id,
            faculty_id,
            action_type,
            doubt_title,
            doubt_id,
            created_at
          FROM faculty_activities
          WHERE LOWER(faculty_id) = LOWER($1)
          ORDER BY created_at DESC
          LIMIT $2
          `,
          [email, lim],
        );
        if (res.rowCount > 0) return res.rows;
      }
    } catch {
      // table might not exist yet, fall through to responses-based query
    }

    // Fallback: derive activities from responses table
    if (!email) {
      const res = await this.pool.query(
        `
        SELECT
          r.uuid::text AS id,
          r.responser_email AS faculty_id,
          CASE WHEN COALESCE(r.is_resolved,false) THEN 'resolved' ELSE 'answered' END AS action_type,
          d.title AS doubt_title,
          d.uuid::text AS doubt_id,
          r.created_at
        FROM responses r
        LEFT JOIN doubts d ON d.uuid = r.doubt_uuid
        ORDER BY r.created_at DESC
        LIMIT $1
        `,
        [lim],
      );
      return res.rows;
    }

    const res = await this.pool.query(
      `
      SELECT
        r.uuid::text AS id,
        r.responser_email AS faculty_id,
        CASE WHEN COALESCE(r.is_resolved,false) THEN 'resolved' ELSE 'answered' END AS action_type,
        d.title AS doubt_title,
        d.uuid::text AS doubt_id,
        r.created_at
      FROM responses r
      LEFT JOIN doubts d ON d.uuid = r.doubt_uuid
      WHERE LOWER(r.responser_email) = LOWER($1)
      ORDER BY r.created_at DESC
      LIMIT $2
      `,
      [email, lim],
    );

    return res.rows;
  }

  async addActivity(data: {
    facultyId: string;
    actionType: string;
    doubtTitle: string;
    doubtId: string | null;
  }) {
    const facultyId = String(data.facultyId || "").toLowerCase().trim();
    if (!facultyId) throw new BadRequestException("faculty_id is required");

    const actionType = String(data.actionType || "").trim();
    if (!actionType) throw new BadRequestException("action_type is required");

    const doubtTitle = String(data.doubtTitle || "").trim();

    const res = await this.pool.query(
      `
      INSERT INTO faculty_activities (faculty_id, action_type, doubt_title, doubt_id)
      VALUES ($1, $2, $3, $4)
      RETURNING id::text, faculty_id, action_type, doubt_title, doubt_id, created_at
      `,
      [facultyId, actionType, doubtTitle, data.doubtId || null],
    );

    return res.rows[0];
  }
}
