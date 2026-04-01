import {
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { GamificationService } from '../gamification/gamification.service';

@Injectable()
export class DoubtsService {
  constructor(
    @Inject('PG_POOL') private readonly pool: Pool,
    private readonly gamification: GamificationService,
  ) {}

  private normEmail(e: any) {
    return String(e || '').toLowerCase().trim();
  }

  private normRole(r: any) {
    return String(r || 'student').toLowerCase().trim();
  }

  async findOne(uuid: string, user?: { email?: string; role?: string }) {
    const id = String(uuid || '').trim();
    if (!id) throw new BadRequestException('uuid is required');

    const rowRes = await this.pool.query(
      `
      SELECT
        d.uuid::text AS id,
        d.title,
        d.description,
        s.name AS subject,
        d.subject_id,
        d.topic,
        d.category,
        d.status,
        d.response_count,
        d.created_at,
        d.updated_at,
        d.image_url,

        d.is_anonymous,
        d.anonymous_label,

        d.is_faq,
        d.faq_marked_by,
        d.faq_marked_at,

        d.collaborative_answer_content,
        d.collaborative_answer_updated_by,
        d.collaborative_answer_updated_at,

        u.email AS author_id,
        CASE
          WHEN d.is_anonymous THEN COALESCE(d.anonymous_label,'Working Professional')
          ELSE u.name
        END AS author_name,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.avatar END AS author_avatar,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.job_title END AS author_job_title,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.industry END AS author_industry,
        CASE WHEN d.is_anonymous THEN 'student' ELSE u.role END AS author_role
      FROM doubts d
      JOIN subjects s ON s.id = d.subject_id
      LEFT JOIN users u ON LOWER(u.email) = LOWER(d.author_email)
      WHERE d.uuid::text = $1
      LIMIT 1
      `,
      [id],
    );

    if (rowRes.rowCount === 0) throw new NotFoundException('Doubt not found');

    const row = rowRes.rows[0];

    // Authz: students can only access doubts in their enrollment, faculty only mapped
    if (user?.email) {
      const role = this.normRole(user.role);
      const email = this.normEmail(user.email);
      if (role === 'student' || role === 'professional') {
        const ok = await this.pool.query(
          `SELECT 1 FROM student_subjects WHERE LOWER(student_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
          [email, row.subject_id],
        );
        if (ok.rowCount === 0) throw new ForbiddenException('Not enrolled in this subject');
      }
      if (role === 'faculty' || role === 'ta' || role === 'mentor') {
        const ok = await this.pool.query(
          `SELECT 1 FROM faculty_subjects WHERE LOWER(faculty_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
          [email, row.subject_id],
        );
        if (ok.rowCount === 0) throw new ForbiddenException('Not mapped to this subject');
      }
    }

    return row;
  }

  async findAll(user: { email?: string; role?: string }) {
    const role = this.normRole(user?.role);
    const email = this.normEmail(user?.email);
    if (!email) throw new BadRequestException('Invalid user');

    // Admin/moderator can see all
    if (role === 'admin' || role === 'moderator') {
      const res = await this.pool.query(
        `
        SELECT
          d.uuid::text AS id,
          d.title,
          d.description,
          s.name AS subject,
          d.topic,
          d.category,
          d.status,
          d.response_count,
          d.created_at,
          d.updated_at,
          d.image_url,
          d.is_anonymous,
          d.anonymous_label,
          d.is_faq,
          d.faq_marked_by,
          d.faq_marked_at,
          d.collaborative_answer_content,
          d.collaborative_answer_updated_by,
          d.collaborative_answer_updated_at,
          u.email AS author_id,
          CASE
            WHEN d.is_anonymous THEN COALESCE(d.anonymous_label,'Working Professional')
            ELSE u.name
          END AS author_name,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.avatar END AS author_avatar,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.job_title END AS author_job_title,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.industry END AS author_industry,
          CASE WHEN d.is_anonymous THEN 'student' ELSE u.role END AS author_role
        FROM doubts d
        JOIN subjects s ON s.id = d.subject_id
        LEFT JOIN users u ON LOWER(u.email)=LOWER(d.author_email)
        ORDER BY d.created_at DESC
        `,
      );
      return res.rows;
    }

    if (role === 'faculty' || role === 'ta' || role === 'mentor') {
      const res = await this.pool.query(
        `
        SELECT
          d.uuid::text AS id,
          d.title,
          d.description,
          s.name AS subject,
          d.topic,
          d.category,
          d.status,
          d.response_count,
          d.created_at,
          d.updated_at,
          d.image_url,
          d.is_anonymous,
          d.anonymous_label,
          d.is_faq,
          d.faq_marked_by,
          d.faq_marked_at,
          d.collaborative_answer_content,
          d.collaborative_answer_updated_by,
          d.collaborative_answer_updated_at,
          u.email AS author_id,
          CASE
            WHEN d.is_anonymous THEN COALESCE(d.anonymous_label,'Working Professional')
            ELSE u.name
          END AS author_name,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.avatar END AS author_avatar,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.job_title END AS author_job_title,
          CASE WHEN d.is_anonymous THEN NULL ELSE u.industry END AS author_industry,
          CASE WHEN d.is_anonymous THEN 'student' ELSE u.role END AS author_role
        FROM doubts d
        JOIN subjects s ON s.id = d.subject_id
        JOIN faculty_subjects fs ON fs.subject_id = d.subject_id AND LOWER(fs.faculty_email)=LOWER($1)
        LEFT JOIN users u ON LOWER(u.email)=LOWER(d.author_email)
        ORDER BY d.created_at DESC
        `,
        [email],
      );
      return res.rows;
    }

    // student: only enrolled
    const res = await this.pool.query(
      `
      SELECT
        d.uuid::text AS id,
        d.title,
        d.description,
        s.name AS subject,
        d.topic,
        d.category,
        d.status,
        d.response_count,
        d.created_at,
        d.updated_at,
        d.image_url,
        d.is_anonymous,
        d.anonymous_label,
        d.is_faq,
        d.faq_marked_by,
        d.faq_marked_at,
        d.collaborative_answer_content,
        d.collaborative_answer_updated_by,
        d.collaborative_answer_updated_at,
        u.email AS author_id,
        CASE
          WHEN d.is_anonymous THEN COALESCE(d.anonymous_label,'Working Professional')
          ELSE u.name
        END AS author_name,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.avatar END AS author_avatar,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.job_title END AS author_job_title,
        CASE WHEN d.is_anonymous THEN NULL ELSE u.industry END AS author_industry,
        CASE WHEN d.is_anonymous THEN 'student' ELSE u.role END AS author_role
      FROM doubts d
      JOIN subjects s ON s.id = d.subject_id
      JOIN student_subjects ss ON ss.subject_id = d.subject_id AND LOWER(ss.student_email)=LOWER($1)
      LEFT JOIN users u ON LOWER(u.email)=LOWER(d.author_email)
      ORDER BY d.created_at DESC
      `,
      [email],
    );

    return res.rows;
  }

  async create(data: any, user: { email?: string; role?: string }) {
    const email = this.normEmail(user?.email);
    const role = this.normRole(user?.role);

    if (!email) throw new BadRequestException('Invalid user');
    if (role !== 'student' && role !== 'professional') {
      throw new ForbiddenException('Only students can create doubts');
    }

    const title = String(data?.title || '').trim();
    const description = String(data?.description || '').trim();
    const category = String(data?.category || '').trim();
    const topic = String(data?.topic || '').trim() || null;

    const subjectId = Number(data?.subjectId);
    if (!Number.isFinite(subjectId)) throw new BadRequestException('subjectId is required');

    if (!title) throw new BadRequestException('title is required');
    if (!description) throw new BadRequestException('description is required');
    if (!category) throw new BadRequestException('category is required');

    // ensure enrolled
    const enrolled = await this.pool.query(
      `SELECT 1 FROM student_subjects WHERE LOWER(student_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
      [email, subjectId],
    );
    if (enrolled.rowCount === 0) throw new ForbiddenException('Student is not enrolled in this subject');

    // ensure user exists
    await this.pool.query(
      `
      INSERT INTO users (email, name, role, avatar)
      VALUES ($1, $2, 'student', $3)
      ON CONFLICT (email) DO NOTHING
      `,
      [email, String(email).split('@')[0], String(email)[0]?.toUpperCase() || 'U'],
    );

    const anonBool = Boolean(String(data?.isAnonymous || '').toLowerCase() === 'true' || data?.isAnonymous === true);
    const anonLabel = (String(data?.anonymousLabel || '').trim() || 'Working Professional').slice(0, 60);

    const imageUrl = data?.imageUrl || null;

    const insertRes = await this.pool.query(
      `
      INSERT INTO doubts
        (title, description, subject_id, topic, category, status, author_email, image_url, is_anonymous, anonymous_label)
      VALUES
        ($1,$2,$3,$4,$5,'unanswered',$6,$7,$8,$9)
      RETURNING uuid::text AS id
      `,
      [title, description, subjectId, topic, category, email, imageUrl, anonBool, anonBool ? anonLabel : null],
    );

    // Award XP for asking a doubt
    try {
      await this.gamification.awardXP(email, 'ask_doubt', { doubt_id: insertRes.rows[0].id });
    } catch { /* non-critical */ }

    return this.findOne(insertRes.rows[0].id, { email, role });
  }

  // Faculty queue is same as findAll but for staff; keep endpoint for UI compatibility
  async facultyQueue(user: { email?: string; role?: string }) {
    return this.findAll(user);
  }

  async context(limit = 50) {
    const lim = Math.max(1, Math.min(Number(limit) || 50, 200));
    const res = await this.pool.query(
      `
      SELECT
        d.uuid::text AS id,
        d.title,
        s.name AS subject,
        d.category,
        d.status,
        d.response_count,
        d.is_faq,
        d.is_anonymous,
        d.anonymous_label
      FROM doubts d
      JOIN subjects s ON s.id = d.subject_id
      ORDER BY d.created_at DESC
      LIMIT $1
      `,
      [lim],
    );

    return res.rows;
  }

  async updateDoubt(uuid: string, patch: any) {
    const id = String(uuid || '').trim();
    if (!id) throw new BadRequestException('uuid is required');

    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;

    const set = (col: string, val: any) => {
      fields.push(`${col} = $${i++}`);
      values.push(val);
    };

    if (typeof patch?.status === 'string') {
      const s = String(patch.status).toLowerCase().trim();
      if (!['unanswered', 'answered', 'resolved'].includes(s)) {
        throw new BadRequestException('Invalid status');
      }
      set('status', s);
    }

    if (typeof patch?.is_faq === 'boolean') set('is_faq', patch.is_faq);
    if (typeof patch?.faq_marked_by !== 'undefined') set('faq_marked_by', patch.faq_marked_by);
    if (typeof patch?.faq_marked_at !== 'undefined') set('faq_marked_at', patch.faq_marked_at);

    if (typeof patch?.collaborative_answer_content !== 'undefined') set('collaborative_answer_content', patch.collaborative_answer_content);
    if (typeof patch?.collaborative_answer_updated_by !== 'undefined') set('collaborative_answer_updated_by', patch.collaborative_answer_updated_by);
    if (typeof patch?.collaborative_answer_updated_at !== 'undefined') set('collaborative_answer_updated_at', patch.collaborative_answer_updated_at);

    if (!fields.length) throw new BadRequestException('No valid fields');

    set('updated_at', new Date());

    values.push(id);

    await this.pool.query(
      `UPDATE doubts SET ${fields.join(', ')} WHERE uuid::text = $${i}`,
      values,
    );

    return this.findOne(id);
  }
}
