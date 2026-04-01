import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { CreateResponseDto } from './dto/create-response.dto';
import { GamificationService } from '../gamification/gamification.service';

@Injectable()
export class ResponsesService {
  constructor(
    @Inject('PG_POOL') private readonly db: Pool,
    private readonly gamification: GamificationService,
  ) {}

  async getResponsesForDoubt(doubtUuid: string) {
    const doubt = await this.db.query('SELECT uuid FROM doubts WHERE uuid = $1', [
      doubtUuid,
    ]);
    if (doubt.rowCount === 0) throw new NotFoundException('Doubt not found');

    const result = await this.db.query(
      `
      SELECT
        r.uuid::text AS id,
        r.doubt_uuid::text AS doubt_id,
        r.content,
        r.created_at,

        COALESCE(r.helpful_count, 0) AS helpful_count,
        COALESCE(r.likes, 0) AS likes,
        COALESCE(r.is_resolved, false) AS is_resolved,
        COALESCE(r.is_faculty_verified, false) AS is_faculty_verified,

        u.email AS author_id,
        u.name AS author_name,
        u.avatar AS author_avatar,
        u.job_title AS author_job_title,
        u.industry AS author_industry,
        u.role AS author_role
      FROM responses r
      LEFT JOIN users u ON LOWER(r.responser_email) = LOWER(u.email)
      WHERE r.doubt_uuid = $1
      ORDER BY r.created_at ASC
      `,
      [doubtUuid],
    );

    return result.rows;
  }

  async createResponseForDoubt(
    doubtUuid: string,
    dto: CreateResponseDto,
    user: { email?: string; role?: string; name?: string },
  ) {
    if (!dto?.content?.trim()) throw new BadRequestException('content is required');
    if (!user?.email) throw new BadRequestException('Invalid user');

    const client = await this.db.connect();

    try {
      await client.query('BEGIN');

      const doubtRes = await client.query(
        `SELECT uuid, status, subject_id FROM doubts WHERE uuid = $1 FOR UPDATE`,
        [doubtUuid],
      );
      if (doubtRes.rowCount === 0) throw new NotFoundException('Doubt not found');

      const userEmail = user.email.toLowerCase();
      const role = String(user?.role || '').toLowerCase().trim();
      const subjectId = Number(doubtRes.rows[0]?.subject_id);

      // ✅ Faculty/TA/Mentor can answer ONLY mapped subjects (admin bypass)
      if (['faculty','ta','mentor'].includes(role)) {
        const ok = await client.query(
          `SELECT 1 FROM faculty_subjects WHERE LOWER(faculty_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
          [userEmail, subjectId],
        );
        if (ok.rowCount === 0) {
          throw new ForbiddenException('Not mapped to this subject');
        }
      }


      const userRes = await client.query(
        `SELECT email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [userEmail],
      );
      if (userRes.rowCount === 0) {
        throw new BadRequestException('User not found in database');
      }

      const inserted = await client.query(
        `
        INSERT INTO responses (doubt_uuid, content, responser_email)
        VALUES ($1, $2, $3)
        RETURNING uuid, doubt_uuid, content, created_at, responser_email;
        `,
        [doubtUuid, dto.content.trim(), userEmail],
      );

      const row = inserted.rows[0];

      // ✅ increment response_count + status open->answered
      await client.query(
        `
        UPDATE doubts
        SET
          response_count = COALESCE(response_count, 0) + 1,
          status = CASE WHEN status = 'unanswered' THEN 'answered' ELSE status END,
          updated_at = NOW()
        WHERE uuid = $1
        `,
        [doubtUuid],
      );

      const withAuthor = await client.query(
        `
        SELECT
          $1::uuid AS id,
          $2::uuid AS doubt_id,
          $3::text AS content,
          $4::timestamptz AS created_at,

          0::int AS helpful_count,
          0::int AS likes,
          false::boolean AS is_resolved,
          false::boolean AS is_faculty_verified,

          u.email AS author_id,
          u.name AS author_name,
          u.avatar AS author_avatar,
          u.job_title AS author_job_title,
          u.industry AS author_industry,
          u.role AS author_role
        FROM users u
        WHERE LOWER(u.email) = LOWER($5)
        `,
        [row.uuid, row.doubt_uuid, row.content, row.created_at, row.responser_email],
      );

      await client.query('COMMIT');

      // Award XP for answering a doubt
      try {
        await this.gamification.awardXP(row.responser_email, 'answer_doubt', { doubt_uuid: doubtUuid });
      } catch { /* non-critical */ }

      return withAuthor.rows[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async updateResponse(
    doubtUuid: string,
    responseUuid: string,
    updates: {
      content?: string;
      likes?: number;
      helpful_count?: number;
      is_resolved?: boolean;
    },
    user?: { email?: string; role?: string },
  ) {
    const existing = await this.db.query(
      `SELECT uuid, responser_email FROM responses WHERE uuid=$1 AND doubt_uuid=$2`,
      [responseUuid, doubtUuid],
    );
    if (existing.rowCount === 0) throw new NotFoundException('Response not found');

    const ownerEmail = String(existing.rows[0].responser_email || '').toLowerCase();
    const callerEmail = String(user?.email || '').toLowerCase();
    const callerRole = String(user?.role || '').toLowerCase();

    const isStaff = ['faculty', 'ta', 'mentor', 'admin'].includes(callerRole);
    const isOwner = !!callerEmail && callerEmail === ownerEmail;

    if (typeof updates.content === 'string') {
      if (!isOwner && !isStaff) {
        throw new ForbiddenException('Not allowed to edit this response');
      }
      const trimmed = updates.content.trim();
      if (!trimmed) throw new BadRequestException('content cannot be empty');
    }

    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (typeof updates.content === 'string') {
      fields.push(`content = $${idx++}`);
      values.push(updates.content.trim());
    }
    if (typeof updates.likes === 'number') {
      fields.push(`likes = $${idx++}`);
      values.push(updates.likes);
    }
    if (typeof updates.helpful_count === 'number') {
      fields.push(`helpful_count = $${idx++}`);
      values.push(updates.helpful_count);
    }
    if (typeof updates.is_resolved === 'boolean') {
      fields.push(`is_resolved = $${idx++}`);
      values.push(updates.is_resolved);
    }

    if (fields.length === 0) throw new BadRequestException('No valid fields to update');

    values.push(responseUuid, doubtUuid);

    await this.db.query(
      `
      UPDATE responses
      SET ${fields.join(', ')}
      WHERE uuid = $${idx++} AND doubt_uuid = $${idx++}
      `,
      values,
    );

    // ✅ If someone updates is_resolved via updateResponse, keep doubt status in sync
    if (typeof updates.is_resolved === 'boolean') {
      await this.syncDoubtStatusFromResponses(doubtUuid);
    }

    const full = await this.db.query(
      `
      SELECT
        r.uuid::text AS id,
        r.doubt_uuid::text AS doubt_id,
        r.content,
        r.created_at,

        COALESCE(r.helpful_count, 0) AS helpful_count,
        COALESCE(r.likes, 0) AS likes,
        COALESCE(r.is_resolved, false) AS is_resolved,
        COALESCE(r.is_faculty_verified, false) AS is_faculty_verified,

        u.email AS author_id,
        u.name AS author_name,
        u.avatar AS author_avatar,
        u.job_title AS author_job_title,
        u.industry AS author_industry,
        u.role AS author_role
      FROM responses r
      LEFT JOIN users u ON LOWER(r.responser_email) = LOWER(u.email)
      WHERE r.uuid = $1
      `,
      [responseUuid],
    );

    return full.rows[0];
  }

  async verifyResponse(doubtUuid: string, responseUuid: string) {
    const res = await this.db.query(
      `
      UPDATE responses
      SET is_faculty_verified = true
      WHERE uuid=$1 AND doubt_uuid=$2
      RETURNING uuid;
      `,
      [responseUuid, doubtUuid],
    );
    if (res.rowCount === 0) throw new NotFoundException('Response not found');
    return { ok: true };
  }

  /**
   * ✅ BEST FIX: toggle resolve + sync doubt.status
   * - only ONE response per doubt should be resolved at a time (Phase-1 clean)
   */
  async toggleResolveResponse(doubtUuid: string, responseUuid: string) {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');

      // lock doubt row
      const d = await client.query(
        `SELECT uuid, status, subject_id FROM doubts WHERE uuid = $1 FOR UPDATE`,
        [doubtUuid],
      );
      if (d.rowCount === 0) throw new NotFoundException('Doubt not found');

      // lock response row
      const r = await client.query(
        `SELECT uuid, is_resolved FROM responses WHERE uuid=$1 AND doubt_uuid=$2 FOR UPDATE`,
        [responseUuid, doubtUuid],
      );
      if (r.rowCount === 0) throw new NotFoundException('Response not found');

      const currently = !!r.rows[0].is_resolved;
      const next = !currently;

      if (next) {
        // ✅ make all others false (ensures single resolved)
        await client.query(
          `UPDATE responses SET is_resolved = false WHERE doubt_uuid = $1`,
          [doubtUuid],
        );
      }

      const upd = await client.query(
        `
        UPDATE responses
        SET is_resolved = $1
        WHERE uuid=$2 AND doubt_uuid=$3
        RETURNING is_resolved;
        `,
        [next, responseUuid, doubtUuid],
      );

      // ✅ Sync doubt status based on any resolved response
      await this.syncDoubtStatusFromResponses(doubtUuid, client);

      await client.query('COMMIT');
      return { ok: true, is_resolved: upd.rows[0].is_resolved };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  /**
   * ✅ helper: doubt.status should reflect responses
   * - if any response resolved => doubt.status = 'resolved'
   * - else if response_count > 0 => 'answered'
   * - else => 'open'
   */
  private async syncDoubtStatusFromResponses(doubtUuid: string, client?: any) {
    const db = client ?? this.db;

    const anyResolved = await db.query(
      `SELECT 1 FROM responses WHERE doubt_uuid = $1 AND COALESCE(is_resolved,false) = true LIMIT 1`,
      [doubtUuid],
    );

    if (anyResolved.rowCount > 0) {
      await db.query(
        `UPDATE doubts SET status='resolved', updated_at=NOW() WHERE uuid=$1`,
        [doubtUuid],
      );
      return;
    }

    const hasAnyResponse = await db.query(
      `SELECT 1 FROM responses WHERE doubt_uuid = $1 LIMIT 1`,
      [doubtUuid],
    );

    if (hasAnyResponse.rowCount > 0) {
      await db.query(
        `UPDATE doubts SET status='answered', updated_at=NOW() WHERE uuid=$1 AND status <> 'resolved'`,
        [doubtUuid],
      );
    } else {
      await db.query(
        `UPDATE doubts SET status='open', updated_at=NOW() WHERE uuid=$1`,
        [doubtUuid],
      );
    }
  }
}
