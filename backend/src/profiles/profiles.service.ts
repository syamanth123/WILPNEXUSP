import { Inject, Injectable } from "@nestjs/common";
import { Pool } from "pg";

@Injectable()
export class ProfilesService {
  constructor(@Inject("PG_POOL") private pool: Pool) {}

  async findByRole(role?: string) {
    if (role) {
      const { rows } = await this.pool.query(
        `SELECT * FROM profiles WHERE role = $1 ORDER BY created_at DESC LIMIT 1`,
        [role],
      );
      return rows[0] || null;
    }
    const { rows } = await this.pool.query(
      `SELECT * FROM profiles ORDER BY created_at DESC`,
    );
    return rows;
  }

  async findOne(id: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM profiles WHERE id = $1`,
      [id],
    );
    return rows[0] || null;
  }

  async create(body: Record<string, any>) {
    const { rows } = await this.pool.query(
      `INSERT INTO profiles (name, email, avatar, avatar_url, role, job_title, industry, semester, department, subjects, program)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        body.name,
        body.email,
        body.avatar || "",
        body.avatar_url || null,
        body.role || "student",
        body.job_title || null,
        body.industry || null,
        body.semester || null,
        body.department || null,
        body.subjects || [],
        body.program || null,
      ],
    );
    return rows[0];
  }

  async update(id: string, body: Record<string, any>) {
    // Build dynamic UPDATE
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    const allowed = [
      "name", "email", "avatar", "avatar_url", "role",
      "job_title", "industry", "semester", "department", "subjects", "program",
    ];

    for (const key of allowed) {
      if (key in body) {
        fields.push(`${key} = $${idx}`);
        values.push(body[key]);
        idx++;
      }
    }

    if (fields.length === 0) return this.findOne(id);

    fields.push(`updated_at = now()`);
    values.push(id);

    const sql = `UPDATE profiles SET ${fields.join(", ")} WHERE id = $${idx} RETURNING *`;
    const { rows } = await this.pool.query(sql, values);
    return rows[0];
  }
}
