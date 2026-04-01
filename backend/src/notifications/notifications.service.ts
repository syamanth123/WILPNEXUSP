import { Inject, Injectable } from "@nestjs/common";
import { Pool } from "pg";
import { CreateNotificationDto } from "./dto/notification.dto";

@Injectable()
export class NotificationsService {
  constructor(@Inject("PG_POOL") private readonly db: Pool) {}

  async list(role: string, limit = 20, userId?: string) {
    const r = (role || "student").toLowerCase().trim();
    const lim = Math.min(Number(limit) || 20, 100);
    const uid = String(userId || '').toLowerCase().trim();

    if (uid) {
      const res = await this.db.query(
        `
        SELECT *
        FROM notifications
        WHERE user_role = $1
          AND (
            COALESCE(NULLIF(TRIM(user_id), ''), '') = ''
            OR LOWER(user_id) = LOWER($3)
          )
        ORDER BY created_at DESC
        LIMIT $2
        `,
        [r, lim, uid],
      );

      return res.rows;
    }

    const res = await this.db.query(
      `
      SELECT *
      FROM notifications
      WHERE user_role = $1
      ORDER BY created_at DESC
      LIMIT $2
      `,
      [r, lim],
    );

    return res.rows;
  }

  async create(dto: CreateNotificationDto) {
    const role = String(dto.user_role || "student").toLowerCase().trim();

    const res = await this.db.query(
      `
      INSERT INTO notifications
        (user_id, user_role, title, message, type, related_doubt_id)
      VALUES ($1,$2,$3,$4,$5,$6)
      RETURNING *
      `,
      [
        dto.user_id || null,
        role,
        dto.title,
        dto.message,
        dto.type || "info",
        dto.related_doubt_id || null,
      ],
    );

    return res.rows[0];
  }

  async markAsRead(id: string, role?: string, userId?: string) {
    const normalizedRole = String(role || 'student').toLowerCase().trim();
    const normalizedUserId = String(userId || '').toLowerCase().trim();

    if (normalizedUserId) {
      await this.db.query(
        `
        UPDATE notifications
        SET is_read = TRUE
        WHERE id = $1
          AND user_role = $2
          AND (
            COALESCE(NULLIF(TRIM(user_id), ''), '') = ''
            OR LOWER(user_id) = LOWER($3)
          )
        `,
        [id, normalizedRole, normalizedUserId],
      );
      return { ok: true };
    }

    await this.db.query(`UPDATE notifications SET is_read = TRUE WHERE id = $1`, [id]);
    return { ok: true };
  }

  async markAllAsRead(userRole: string, userId?: string) {
    const r = String(userRole || "student").toLowerCase().trim();
    const uid = String(userId || '').toLowerCase().trim();

    if (uid) {
      await this.db.query(
        `
        UPDATE notifications
        SET is_read = TRUE
        WHERE user_role = $1
          AND (
            COALESCE(NULLIF(TRIM(user_id), ''), '') = ''
            OR LOWER(user_id) = LOWER($2)
          )
        `,
        [r, uid],
      );
      return { ok: true };
    }

    await this.db.query(`UPDATE notifications SET is_read = TRUE WHERE user_role = $1`, [r]);
    return { ok: true };
  }
}
