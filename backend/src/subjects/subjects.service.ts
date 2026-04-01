import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class SubjectsService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  async listActive() {
    const res = await this.db.query(
      `SELECT id, code, name, is_active AS "isActive" FROM subjects WHERE is_active = TRUE ORDER BY name ASC`,
    );
    return res.rows;
  }

  async getMySubjects(user: { email?: string; role?: string }) {
    const email = String(user?.email || '').toLowerCase().trim();
    if (!email) throw new BadRequestException('Invalid user');

    const role = String(user?.role || 'student').toLowerCase().trim();

    if (role === 'faculty' || role === 'ta' || role === 'mentor') {
      const res = await this.db.query(
        `
        SELECT s.id, s.code, s.name
        FROM faculty_subjects fs
        JOIN subjects s ON s.id = fs.subject_id
        WHERE LOWER(fs.faculty_email) = LOWER($1)
        ORDER BY s.name ASC
        `,
        [email],
      );
      return { role, subjects: res.rows };
    }

    // student (and others) -> enrolled subjects
    const res = await this.db.query(
      `
      SELECT s.id, s.code, s.name
      FROM student_subjects ss
      JOIN subjects s ON s.id = ss.subject_id
      WHERE LOWER(ss.student_email) = LOWER($1)
      ORDER BY s.name ASC
      `,
      [email],
    );

    return { role, subjects: res.rows };
  }

  // Faculty can self-manage; student cannot (admin-only)
  async setMySubjects(user: { email?: string; role?: string }, subjectIds: number[]) {
    const email = String(user?.email || '').toLowerCase().trim();
    if (!email) throw new BadRequestException('Invalid user');

    const role = String(user?.role || 'student').toLowerCase().trim();
    const ids = Array.from(new Set((subjectIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x))));

    if (role === 'student' || role === 'professional') {
      throw new ForbiddenException('Students cannot change enrollments. Use admin enrollment API.');
    }

    if (!(role === 'faculty' || role === 'ta' || role === 'mentor' || role === 'admin')) {
      throw new ForbiddenException('Not allowed');
    }

    // Validate subjects exist + active
    if (ids.length > 0) {
      const chk = await this.db.query(
        `SELECT id FROM subjects WHERE is_active = TRUE AND id = ANY($1::int[])`,
        [ids],
      );
      const found = new Set(chk.rows.map((r) => Number(r.id)));
      const missing = ids.filter((id) => !found.has(id));
      if (missing.length) throw new BadRequestException(`Invalid subjectIds: ${missing.join(', ')}`);
    }

    // Replace mapping
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');

      await client.query(`DELETE FROM faculty_subjects WHERE LOWER(faculty_email) = LOWER($1)`, [email]);

      if (ids.length) {
        await client.query(
          `
          INSERT INTO faculty_subjects (faculty_email, subject_id)
          SELECT $1, x
          FROM UNNEST($2::int[]) AS x
          ON CONFLICT DO NOTHING
          `,
          [email, ids],
        );
      }

      await client.query('COMMIT');
      return this.getMySubjects({ email, role: 'faculty' });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  // Admin-only: set enrollments / teach mapping for any user
  async adminGetUserSubjects(
    admin: { email?: string; role?: string },
    targetEmail: string,
    targetRole: 'student' | 'faculty',
  ) {
    const adminRole = String(admin?.role || '').toLowerCase().trim();
    if (adminRole !== 'admin') throw new ForbiddenException('Admin only');

    const email = String(targetEmail || '').toLowerCase().trim();
    if (!email) throw new BadRequestException('target email required');

    const u = await this.db.query(`SELECT email, role FROM users WHERE LOWER(email)=LOWER($1) LIMIT 1`, [email]);
    if (u.rowCount === 0) throw new NotFoundException('User not found');

    const table = targetRole === 'faculty' ? 'faculty_subjects' : 'student_subjects';
    const col = targetRole === 'faculty' ? 'faculty_email' : 'student_email';

    const res = await this.db.query(
      `
        SELECT s.id, s.code, s.name
        FROM ${table} m
        JOIN subjects s ON s.id = m.subject_id
        WHERE LOWER(m.${col}) = LOWER($1)
        ORDER BY s.name ASC
      `,
      [email],
    );

    return { email, targetRole, subjects: res.rows };
  }

  // Admin-only: set enrollments / teach mapping for any user
  async adminSetUserSubjects(
    admin: { email?: string; role?: string },
    targetEmail: string,
    targetRole: 'student' | 'faculty',
    subjectIds: number[],
  ) {
    const adminRole = String(admin?.role || '').toLowerCase().trim();
    if (adminRole !== 'admin') throw new ForbiddenException('Admin only');

    const email = String(targetEmail || '').toLowerCase().trim();
    if (!email) throw new BadRequestException('target email required');

    const ids = Array.from(new Set((subjectIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x))));

    // ensure user exists
    const u = await this.db.query(`SELECT email, role FROM users WHERE LOWER(email)=LOWER($1) LIMIT 1`, [email]);
    if (u.rowCount === 0) throw new NotFoundException('User not found');

    // Validate subjects exist + active
    if (ids.length > 0) {
      const chk = await this.db.query(
        `SELECT id FROM subjects WHERE is_active = TRUE AND id = ANY($1::int[])`,
        [ids],
      );
      const found = new Set(chk.rows.map((r) => Number(r.id)));
      const missing = ids.filter((id) => !found.has(id));
      if (missing.length) throw new BadRequestException(`Invalid subjectIds: ${missing.join(', ')}`);
    }

    const table = targetRole === 'faculty' ? 'faculty_subjects' : 'student_subjects';
    const col = targetRole === 'faculty' ? 'faculty_email' : 'student_email';

    const client = await this.db.connect();
    try {
      await client.query('BEGIN');

      await client.query(`DELETE FROM ${table} WHERE LOWER(${col}) = LOWER($1)`, [email]);

      if (ids.length) {
        await client.query(
          `
          INSERT INTO ${table} (${col}, subject_id)
          SELECT $1, x
          FROM UNNEST($2::int[]) AS x
          ON CONFLICT DO NOTHING
          `,
          [email, ids],
        );
      }

      await client.query('COMMIT');

      // Return current mapping
      const res = await this.db.query(
        `
        SELECT s.id, s.code, s.name
        FROM ${table} m
        JOIN subjects s ON s.id = m.subject_id
        WHERE LOWER(m.${col}) = LOWER($1)
        ORDER BY s.name ASC
        `,
        [email],
      );

      return { email, targetRole, subjects: res.rows };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async isStudentEnrolled(studentEmail: string, subjectId: number) {
    const res = await this.db.query(
      `SELECT 1 FROM student_subjects WHERE LOWER(student_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
      [studentEmail, subjectId],
    );
    return res.rowCount > 0;
  }

  async isFacultyMapped(facultyEmail: string, subjectId: number) {
    const res = await this.db.query(
      `SELECT 1 FROM faculty_subjects WHERE LOWER(faculty_email)=LOWER($1) AND subject_id=$2 LIMIT 1`,
      [facultyEmail, subjectId],
    );
    return res.rowCount > 0;
  }
}
