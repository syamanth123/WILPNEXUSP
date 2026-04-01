import { Inject, Injectable, Logger } from "@nestjs/common";
import { Pool } from "pg";
import { GamificationService } from "../gamification/gamification.service";

@Injectable()
export class QuizResultsService {
  private readonly logger = new Logger(QuizResultsService.name);

  constructor(
    @Inject("PG_POOL") private pool: Pool,
    private readonly gamification: GamificationService,
  ) {}

  async findAll(studentName?: string) {
    if (studentName) {
      const { rows } = await this.pool.query(
        `SELECT qr.*, 
                (SELECT json_agg(qf ORDER BY qf.created_at DESC) 
                 FROM quiz_feedback qf WHERE qf.quiz_result_id = qr.id) AS feedback
         FROM quiz_results qr 
         WHERE qr.student_name = $1 
         ORDER BY qr.created_at DESC`,
        [studentName],
      );
      return rows;
    }
    // Exclude quiz results from faculty/admin/ta/mentor (show only student results)
    const { rows } = await this.pool.query(
      `SELECT qr.*, 
              (SELECT json_agg(qf ORDER BY qf.created_at DESC) 
               FROM quiz_feedback qf WHERE qf.quiz_result_id = qr.id) AS feedback
       FROM quiz_results qr
       LEFT JOIN users u ON LOWER(u.name) = LOWER(qr.student_name)
       WHERE COALESCE(LOWER(u.role), 'student') NOT IN ('faculty', 'admin', 'ta', 'mentor', 'moderator')
          OR u.email IS NULL
       ORDER BY qr.created_at DESC`,
    );
    return rows;
  }

  async create(body: {
    student_name: string;
    workspace: string;
    score: number;
    total_questions: number;
    percentage: number;
    recommendation_level: string;
  }, userEmail?: string) {
    const { rows } = await this.pool.query(
      `INSERT INTO quiz_results (student_name, workspace, score, total_questions, percentage, recommendation_level)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        body.student_name,
        body.workspace,
        body.score,
        body.total_questions,
        body.percentage,
        body.recommendation_level,
      ],
    );
    try {
      const emailToUse = userEmail || null;
      if (emailToUse) {
        await this.gamification.awardXP(emailToUse, 'complete_quiz', {
          quizId: rows[0].id,
          score: body.score,
          percentage: body.percentage,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed to award XP for ${body.student_name}: ${err?.message || err}`);
    }
    return rows[0];
  }

  /* ── Faculty feedback on quiz results ── */

  async getFeedback(quizResultId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM quiz_feedback WHERE quiz_result_id = $1 ORDER BY created_at DESC`,
      [quizResultId],
    );
    return rows;
  }

  async addFeedback(quizResultId: string, body: {
    faculty_name: string;
    feedback_text: string;
    resources?: string;
    flag?: string;
  }) {
    const { rows } = await this.pool.query(
      `INSERT INTO quiz_feedback (quiz_result_id, faculty_name, feedback_text, resources, flag)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        quizResultId,
        body.faculty_name,
        body.feedback_text,
        body.resources || '',
        body.flag || '',
      ],
    );
    return rows[0];
  }

  async updateFeedback(feedbackId: string, body: {
    feedback_text?: string;
    resources?: string;
    flag?: string;
  }) {
    const sets: string[] = [];
    const vals: any[] = [];
    let idx = 1;
    if (body.feedback_text !== undefined) { sets.push(`feedback_text = $${idx++}`); vals.push(body.feedback_text); }
    if (body.resources !== undefined) { sets.push(`resources = $${idx++}`); vals.push(body.resources); }
    if (body.flag !== undefined) { sets.push(`flag = $${idx++}`); vals.push(body.flag); }
    if (sets.length === 0) return null;
    sets.push(`updated_at = now()`);
    vals.push(feedbackId);
    const { rows } = await this.pool.query(
      `UPDATE quiz_feedback SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
      vals,
    );
    return rows[0] || null;
  }

  async deleteFeedback(feedbackId: string) {
    await this.pool.query(`DELETE FROM quiz_feedback WHERE id = $1`, [feedbackId]);
    return { deleted: true };
  }
}
