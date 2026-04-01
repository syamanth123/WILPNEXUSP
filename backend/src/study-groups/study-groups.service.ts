import { Inject, Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class StudyGroupsService {
  constructor(@Inject('PG_POOL') private readonly db: Pool) {}

  private norm(v: any) {
    return String(v || '').toLowerCase().trim();
  }

  private normalizeRole(v: any): 'student' | 'faculty' | 'other' {
    const r = this.norm(v);
    if (r === 'student') return 'student';
    if (r === 'faculty') return 'faculty';
    return 'other';
  }

  private canViewGroup(
    group: { visibility_scope?: string; created_by?: string },
    userRole: 'student' | 'faculty' | 'other',
    userEmail: string,
  ): boolean {
    const visibility = this.norm(group.visibility_scope);
    if (userRole === 'student') {
      return visibility === 'student_exclusive' || visibility === 'faculty_created';
    }
    if (userRole === 'faculty') {
      return visibility === 'faculty_created';
    }
    return visibility === 'faculty_created' || this.norm(group.created_by) === this.norm(userEmail);
  }

  /** Auto-create tables if they don't exist */
  async ensureTables() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS study_groups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(200) NOT NULL,
        description TEXT DEFAULT '',
        subject VARCHAR(200) DEFAULT '',
        workspace VARCHAR(100) DEFAULT 'mathematics',
        topics TEXT[] DEFAULT '{}',
        max_members INT DEFAULT 50,
        is_public BOOLEAN DEFAULT TRUE,
        created_by VARCHAR(200) NOT NULL,
        created_by_role VARCHAR(50) DEFAULT 'student',
        visibility_scope VARCHAR(50) DEFAULT 'student_exclusive',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS study_group_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
        user_email VARCHAR(200) NOT NULL,
        user_name VARCHAR(200) DEFAULT '',
        role VARCHAR(50) DEFAULT 'member',
        joined_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(group_id, user_email)
      );
      CREATE TABLE IF NOT EXISTS study_group_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
        sender_email VARCHAR(200) NOT NULL,
        sender_name VARCHAR(200) DEFAULT '',
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS created_by_role VARCHAR(50) DEFAULT 'student';
      ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS visibility_scope VARCHAR(50) DEFAULT 'student_exclusive';

      CREATE INDEX IF NOT EXISTS idx_study_groups_workspace_visibility
        ON study_groups(workspace, visibility_scope);
      CREATE INDEX IF NOT EXISTS idx_study_groups_created_by
        ON study_groups(created_by);

      UPDATE study_groups g
      SET created_by_role = COALESCE(NULLIF(g.created_by_role, ''), u.role, 'student')
      FROM users u
      WHERE LOWER(u.email) = LOWER(g.created_by)
        AND (g.created_by_role IS NULL OR g.created_by_role = '');

      UPDATE study_groups
      SET visibility_scope = CASE
        WHEN LOWER(COALESCE(created_by_role, 'student')) = 'faculty' THEN 'faculty_created'
        ELSE 'student_exclusive'
      END
      WHERE visibility_scope IS NULL OR visibility_scope = '';
    `);
  }

  async onModuleInit() {
    await this.ensureTables();
  }

  /** List groups with backend-enforced role visibility */
  async findAll(user: { email: string; role?: string }, workspace?: string) {
    const userRole = this.normalizeRole(user.role);
    const whereParts: string[] = [];
    const params: any[] = [user.email];

    if (workspace) {
      params.push(workspace);
      whereParts.push(`g.workspace = $${params.length}`);
    }

    if (userRole === 'student') {
      whereParts.push(`g.visibility_scope IN ('student_exclusive', 'faculty_created')`);
    } else if (userRole === 'faculty') {
      whereParts.push(`g.visibility_scope = 'faculty_created'`);
    } else {
      whereParts.push(`(g.visibility_scope = 'faculty_created' OR LOWER(g.created_by) = LOWER($1))`);
    }

    const where = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    const res = await this.db.query(
      `
      SELECT g.*,
        (SELECT COUNT(*) FROM study_group_members m WHERE m.group_id = g.id)::int AS member_count,
        EXISTS (
          SELECT 1 FROM study_group_members me
          WHERE me.group_id = g.id AND LOWER(me.user_email) = LOWER($1)
        ) AS is_joined,
        (
          SELECT me.role FROM study_group_members me
          WHERE me.group_id = g.id AND LOWER(me.user_email) = LOWER($1)
          LIMIT 1
        ) AS my_role
      FROM study_groups g
      ${where}
      ORDER BY g.created_at DESC
      `,
      params,
    );

    return res.rows.map((row) => ({
      ...row,
      can_join:
        userRole === 'student'
        && !row.is_joined
        && Number(row.member_count || 0) < Number(row.max_members || 0),
    }));
  }

  /** Get single group with members & recent messages */
  async findOne(id: string, user: { email: string; role?: string }) {
    const userRole = this.normalizeRole(user.role);
    const gRes = await this.db.query(
      `SELECT g.*,
        (SELECT COUNT(*) FROM study_group_members m WHERE m.group_id = g.id)::int AS member_count,
        EXISTS (
          SELECT 1 FROM study_group_members me
          WHERE me.group_id = g.id AND LOWER(me.user_email) = LOWER($2)
        ) AS is_joined,
        (
          SELECT me.role FROM study_group_members me
          WHERE me.group_id = g.id AND LOWER(me.user_email) = LOWER($2)
          LIMIT 1
        ) AS my_role
       FROM study_groups g WHERE g.id = $1`,
      [id, user.email],
    );
    if (gRes.rowCount === 0) throw new NotFoundException('Study group not found');

    const group = gRes.rows[0];
    if (!this.canViewGroup(group, userRole, user.email)) {
      throw new ForbiddenException('You are not allowed to view this study group');
    }

    const members = await this.db.query(
      `SELECT user_email, user_name, role, joined_at FROM study_group_members WHERE group_id = $1 ORDER BY joined_at`,
      [id],
    );

    const messages = await this.db.query(
      `SELECT * FROM study_group_messages WHERE group_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [id],
    );

    return {
      ...group,
      members: members.rows,
      recent_messages: messages.rows.reverse(),
      can_join:
        userRole === 'student'
        && !group.is_joined
        && Number(group.member_count || 0) < Number(group.max_members || 0),
    };
  }

  /** Create a new study group */
  async create(data: {
    name: string;
    description?: string;
    subject?: string;
    workspace?: string;
    topics?: string[];
    max_members?: number;
    is_public?: boolean;
  }, user: { email: string; name?: string; role?: string }) {
    if (!data.name?.trim()) throw new BadRequestException('Group name is required');

    const userRole = this.normalizeRole(user.role);
    if (userRole !== 'student' && userRole !== 'faculty') {
      throw new ForbiddenException('Only students and faculty can create study groups');
    }

    const createdByRole = userRole;
    const visibilityScope = userRole === 'faculty' ? 'faculty_created' : 'student_exclusive';

    const client = await this.db.connect();
    try {
      await client.query('BEGIN');

      const gRes = await client.query(
        `INSERT INTO study_groups (name, description, subject, workspace, topics, max_members, is_public, created_by, created_by_role, visibility_scope)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          data.name.trim(),
          data.description || '',
          data.subject || '',
          data.workspace || 'mathematics',
          data.topics || [],
          data.max_members || 50,
          data.is_public !== false,
          user.email,
          createdByRole,
          visibilityScope,
        ],
      );

      // Student creators become owner-members. Faculty creators must not join the group.
      if (userRole === 'student') {
        await client.query(
          `INSERT INTO study_group_members (group_id, user_email, user_name, role) VALUES ($1, $2, $3, 'owner')`,
          [gRes.rows[0].id, user.email, user.name || ''],
        );
      }

      await client.query('COMMIT');
      return {
        ...gRes.rows[0],
        member_count: userRole === 'student' ? 1 : 0,
        is_joined: userRole === 'student',
        my_role: userRole === 'student' ? 'owner' : null,
        can_join: false,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** Join a group */
  async join(groupId: string, user: { email: string; name?: string; role?: string }) {
    const userRole = this.normalizeRole(user.role);
    if (userRole !== 'student') {
      throw new ForbiddenException('Faculty can create groups but cannot join groups');
    }

    const g = await this.db.query(
      `SELECT id, max_members, visibility_scope, created_by FROM study_groups WHERE id = $1`,
      [groupId],
    );
    if (g.rowCount === 0) throw new NotFoundException('Group not found');

    if (!this.canViewGroup(g.rows[0], userRole, user.email)) {
      throw new ForbiddenException('This study group is not visible to your role');
    }

    const count = await this.db.query(
      `SELECT COUNT(*)::int AS c FROM study_group_members WHERE group_id = $1`,
      [groupId],
    );
    if (count.rows[0].c >= g.rows[0].max_members) {
      throw new BadRequestException('Group is full');
    }

    await this.db.query(
      `INSERT INTO study_group_members (group_id, user_email, user_name, role)
       VALUES ($1, $2, $3, 'member')
       ON CONFLICT (group_id, user_email) DO NOTHING`,
      [groupId, user.email, user.name || ''],
    );

    return { ok: true, message: 'Joined group' };
  }

  /** Leave a group */
  async leave(groupId: string, user: { email: string; role?: string }) {
    const userRole = this.normalizeRole(user.role);
    if (userRole !== 'student') {
      throw new ForbiddenException('Faculty cannot join or leave study groups');
    }

    await this.db.query(
      `DELETE FROM study_group_members WHERE group_id = $1 AND user_email = $2 AND role != 'owner'`,
      [groupId, user.email],
    );
    return { ok: true };
  }

  /** Post a message in a group */
  async postMessage(groupId: string, user: { email: string; name?: string; role?: string }, content: string) {
    if (!content?.trim()) throw new BadRequestException('Content is required');

    const userRole = this.normalizeRole(user.role);
    if (userRole !== 'student') {
      throw new ForbiddenException('Only students can post in study group chats');
    }

    // Verify membership
    const mem = await this.db.query(
      `SELECT 1 FROM study_group_members WHERE group_id = $1 AND user_email = $2`,
      [groupId, user.email],
    );
    if (mem.rowCount === 0) throw new ForbiddenException('You must join this group first');

    const res = await this.db.query(
      `INSERT INTO study_group_messages (group_id, sender_email, sender_name, content)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [groupId, user.email, user.name || '', content.trim()],
    );

    return res.rows[0];
  }

  /** Get user's groups */
  async myGroups(user: { email: string; role?: string }) {
    const userRole = this.normalizeRole(user.role);
    if (userRole !== 'student') return [];

    const res = await this.db.query(
      `SELECT g.*, m.role AS my_role, m.joined_at,
        (SELECT COUNT(*) FROM study_group_members WHERE group_id = g.id)::int AS member_count
       FROM study_groups g
       JOIN study_group_members m ON m.group_id = g.id
       WHERE m.user_email = $1
       ORDER BY m.joined_at DESC`,
      [user.email],
    );
    return res.rows;
  }

  /** Get groups created by current user (used for faculty-created groups view) */
  async createdByMe(user: { email: string; role?: string }, workspace?: string) {
    const params: any[] = [user.email];
    const where: string[] = ['LOWER(g.created_by) = LOWER($1)'];

    if (workspace) {
      params.push(workspace);
      where.push(`g.workspace = $${params.length}`);
    }

    const res = await this.db.query(
      `SELECT g.*,
        (SELECT COUNT(*) FROM study_group_members m WHERE m.group_id = g.id)::int AS member_count
       FROM study_groups g
       WHERE ${where.join(' AND ')}
       ORDER BY g.created_at DESC`,
      params,
    );

    return res.rows.map((row) => ({
      ...row,
      can_join: false,
      is_joined: false,
      my_role: this.normalizeRole(user.role) === 'student' ? 'owner' : null,
    }));
  }
}
