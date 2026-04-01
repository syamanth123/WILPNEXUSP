import { Inject, Injectable, Optional, Logger } from "@nestjs/common";
import { Pool, PoolClient } from "pg";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { stat } from "fs/promises";
import * as mammoth from "mammoth";
import pdfParse from "pdf-parse";
import JSZip from "jszip";
import { GeminiModelPreference, GeminiService } from "./gemini.service";

function buildDefaultSystemPrompt(systemPrompt?: string) {
  const s = String(systemPrompt || "").trim();
  if (s) return s;

  return `You are an AI assistant for BITS Pilani WILP Nexus, powered by Google Gemini.
Rules:
- Be clear and step-by-step
- Use markdown formatting
- If solving problems, show steps + final answer
- Give 2-3 quick pitfalls/checks
- Keep concise but complete
- Reference platform data (doubts, KB, quiz results) when relevant
- Support LaTeX math: $inline$ and $$block$$`;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger('AiService');
  private kbCache: Map<string, { data: string; expiry: number }> = new Map();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
  private searchCache: Map<string, { data: any; expiry: number }> = new Map();
  // Add parsed file cache to avoid reparsing
  private parsedFileCache: Map<string, { content: string; expiry: number }> = new Map();

  constructor(
    private readonly geminiService: GeminiService,
    @Optional() @Inject("PG_POOL") private pool?: Pool,
  ) {
    // Preload subjects on startup for ultra-fast mode
    this.initCachedSubjects();
  }

  private cachedSubjects: { id: number; code: string; name: string }[] | null = null;

  private async initCachedSubjects() {
    try {
      const subjects = await this.loadSubjects();
      this.cachedSubjects = subjects;
      setTimeout(() => {
        this.cachedSubjects = null; // Invalidate cache every 5 mins
        this.initCachedSubjects();
      }, 5 * 60 * 1000);
    } catch (e) {
      this.logger.warn("Failed to preload subjects cache");
    }
  }

  private getCachedSubjects(): { id: number; code: string; name: string }[] | null {
    return this.cachedSubjects || [];
  }

  private buildUltraFastTutorPrompt(subjectName?: string): string {
    // Compact prompt, remove duplication
    return `You are an expert AI Tutor for BITS Pilani WILP Nexus. Answer concisely, show steps, use markdown/LaTeX, give 2-3 quick tips. Be encouraging.\n${subjectName ? `Current Subject: ${subjectName}` : ''}`;
  }

  /* ─── NEW: Platform-wide stats for AI context ─── */

  async loadPlatformStats(): Promise<string> {
    if (!this.pool) return "";
    try {
      const [
        usersR, doubtsR, responsesR, subjectsR, kbR, discussionsR, quizR,
        statusR, topSubjectsR, topContribR,
      ] = await Promise.all([
        this.pool.query(`SELECT count(*) AS c FROM users`),
        this.pool.query(`SELECT count(*) AS c FROM doubts`),
        this.pool.query(`SELECT count(*) AS c FROM responses`),
        this.pool.query(`SELECT count(*) AS c, string_agg(name, ', ' ORDER BY name) AS names FROM subjects WHERE is_active = true`),
        this.pool.query(`SELECT count(*) AS c FROM knowledge_base`),
        this.pool.query(`SELECT count(*) AS c FROM discussions`),
        this.pool.query(`SELECT count(*) AS c, COALESCE(round(avg(percentage)), 0) AS avg_score FROM quiz_results`),
        this.pool.query(`SELECT status, count(*) AS c FROM doubts GROUP BY status ORDER BY count(*) DESC`),
        this.pool.query(`SELECT s.name, count(d.uuid) AS doubt_count FROM subjects s LEFT JOIN doubts d ON d.subject_id = s.id GROUP BY s.name ORDER BY doubt_count DESC LIMIT 5`),
        this.pool.query(`SELECT u.name, u.role, count(r.uuid) AS response_count FROM users u JOIN responses r ON r.responser_email = u.email GROUP BY u.name, u.role ORDER BY response_count DESC LIMIT 5`),
      ]);

      const statusBreakdown = statusR.rows.map((r: any) => `${r.status}: ${r.c}`).join(", ");
      const topSubjects = topSubjectsR.rows.map((r: any) => `${r.name} (${r.doubt_count} doubts)`).join(", ");
      const topContributors = topContribR.rows.map((r: any) => `${r.name} [${r.role}] (${r.response_count} responses)`).join(", ");

      return `📊 Platform Overview:
- Users: ${usersR.rows[0]?.c || 0} | Subjects: ${subjectsR.rows[0]?.c || 0} (${subjectsR.rows[0]?.names || "none"})
- Doubts: ${doubtsR.rows[0]?.c || 0} | Responses: ${responsesR.rows[0]?.c || 0}
- Doubt Status: ${statusBreakdown}
- Knowledge Base Resources: ${kbR.rows[0]?.c || 0} | Discussions: ${discussionsR.rows[0]?.c || 0}
- Quizzes Taken: ${quizR.rows[0]?.c || 0} | Avg Score: ${quizR.rows[0]?.avg_score || 0}%
- Top Subjects by Doubts: ${topSubjects}
- Top Contributors: ${topContributors}`;
    } catch (e: any) {
      this.logger.warn(`loadPlatformStats error: ${e?.message}`);
      return "";
    }
  }

  /* ─── NEW: Load recent discussions for richer context ─── */

  async loadDiscussionsContext(workspace?: string, limit = 20): Promise<string> {
    if (!this.pool) return "";
    try {
      let sql = `SELECT d.title, d.description, d.type, d.topics, d.reply_count, d.posted_by, d.workspace
                 FROM discussions d`;
      const params: any[] = [];
      if (workspace) {
        sql += ` WHERE LOWER(d.workspace) = LOWER($1)`;
        params.push(workspace);
      }
      sql += ` ORDER BY d.created_at DESC LIMIT ${Math.min(limit, 50)}`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      return rows.map((r: any, i: number) =>
        `[Discussion ${i + 1}] "${r.title}" (type: ${r.type}, workspace: ${r.workspace}, ${r.reply_count} replies, topics: ${(r.topics || []).join(', ')})\n${(r.description || '').slice(0, 300)}`,
      ).join("\n\n");
    } catch {
      return "";
    }
  }

  /* ─── NEW: Load quiz performance analytics ─── */

  async loadQuizAnalytics(workspace?: string): Promise<string> {
    if (!this.pool) return "";
    try {
      let sql = `SELECT student_name, score, total_questions, percentage, recommendation_level, workspace, created_at
                 FROM quiz_results`;
      const params: any[] = [];
      if (workspace) {
        sql += ` WHERE LOWER(workspace) = LOWER($1)`;
        params.push(workspace);
      }
      sql += ` ORDER BY created_at DESC LIMIT 30`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      const avgScore = Math.round(rows.reduce((s: number, r: any) => s + (r.percentage || 0), 0) / rows.length);
      const byLevel: Record<string, number> = {};
      rows.forEach((r: any) => { byLevel[r.recommendation_level] = (byLevel[r.recommendation_level] || 0) + 1; });
      const levelBreakdown = Object.entries(byLevel).map(([k, v]) => `${k}: ${v}`).join(", ");

      return `📈 Quiz Performance (last ${rows.length} attempts):
- Average Score: ${avgScore}%
- Recommendation Levels: ${levelBreakdown}
- Recent Results: ${rows.slice(0, 5).map((r: any) => `${r.student_name}: ${r.percentage}% (${r.recommendation_level})`).join("; ")}`;
    } catch {
      return "";
    }
  }

  /* ─── NEW: Load FAQ doubts — high-value resolved questions ─── */

  async loadFAQs(subjectId?: number, limit = 20): Promise<string> {
    if (!this.pool) return "";
    try {
      let sql = `SELECT d.title, d.description, d.category, d.topic, s.name AS subject,
                        d.collaborative_answer_content
                 FROM doubts d
                 JOIN subjects s ON s.id = d.subject_id
                 WHERE d.is_faq = true`;
      const params: any[] = [];
      if (subjectId) {
        sql += ` AND d.subject_id = $1`;
        params.push(subjectId);
      }
      sql += ` ORDER BY d.created_at DESC LIMIT ${Math.min(limit, 30)}`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      return rows.map((r: any, i: number) =>
        `[FAQ ${i + 1}] "${r.title}" (${r.subject}/${r.category})\nQ: ${(r.description || '').slice(0, 400)}${r.collaborative_answer_content ? `\nA: ${r.collaborative_answer_content.slice(0, 600)}` : ""}`,
      ).join("\n\n");
    } catch {
      return "";
    }
  }

  /* ─── NEW: Load top responses for resolved doubts ─── */

  async loadResolvedDoubtsWithAnswers(subjectId?: number, limit = 15): Promise<string> {
    if (!this.pool) return "";
    try {
      let sql = `SELECT d.title, d.category, s.name AS subject,
                        r.content AS answer, r.helpful_count, r.is_faculty_verified,
                        u.name AS responder_name, u.role AS responder_role
                 FROM doubts d
                 JOIN subjects s ON s.id = d.subject_id
                 JOIN responses r ON r.doubt_uuid = d.uuid
                 JOIN users u ON u.email = r.responser_email
                 WHERE d.status = 'resolved' AND (r.is_resolved = true OR r.is_faculty_verified = true)`;
      const params: any[] = [];
      if (subjectId) {
        sql += ` AND d.subject_id = $1`;
        params.push(subjectId);
      }
      sql += ` ORDER BY r.helpful_count DESC, r.created_at DESC LIMIT ${Math.min(limit, 30)}`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      return rows.map((r: any, i: number) =>
        `[Resolved ${i + 1}] "${r.title}" (${r.subject}/${r.category})\nBest Answer by ${r.responder_name} [${r.responder_role}]${r.is_faculty_verified ? ' ✅ Faculty Verified' : ''}:\n${(r.answer || '').slice(0, 600)}`,
      ).join("\n\n");
    } catch {
      return "";
    }
  }

  /* ─── Context loading helpers ─── */

  async loadDoubtsContext(subjectId?: number, limit = 100): Promise<string> {
    if (!this.pool) return "";
    try {
      let sql = `
        SELECT d.title, d.description, d.category, d.status, s.name AS subject,
               d.topic, d.response_count
        FROM doubts d
        JOIN subjects s ON s.id = d.subject_id
      `;
      const params: any[] = [];
      if (subjectId) {
        sql += ` WHERE d.subject_id = $1`;
        params.push(subjectId);
      }
      sql += ` ORDER BY d.created_at DESC LIMIT ${Math.min(limit, 200)}`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      return rows
        .map(
          (r, i) =>
            `[Doubt ${i + 1}] "${r.title}" (${r.subject}/${r.category}, ${r.status}, ${r.response_count} responses)\n${(r.description || "").slice(0, 500)}`,
        )
        .join("\n\n");
    } catch {
      return "";
    }
  }

  async loadKnowledgeBase(workspace?: string, limit = 30): Promise<string> {
    if (!this.pool) return "";
    
    // Check cache first
    const cacheKey = `kb_${workspace || "all"}`;
    const cached = this.kbCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return cached.data;
    }

    try {
      let sql = `SELECT id, title, description, file_type, file_url, file_name, workspace,
                        transcript, parsed_content, chapters, parse_status 
                 FROM knowledge_base 
                 WHERE parse_status IN ('completed', 'cached')`;
      const params: any[] = [];
      if (workspace) {
        sql += ` AND LOWER(workspace) = LOWER($${params.length + 1})`;
        params.push(workspace);
      }
      sql += ` ORDER BY created_at DESC LIMIT ${Math.min(limit, 50)}`;
      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      const snippets: string[] = [];
      for (const r of rows) {
        let content = `[📚 ${r.title}] (${r.file_type})`;

        // Prioritize parsed content (99% cases)
        if (r.parsed_content) {
          const contentPreview = String(r.parsed_content).slice(0, 8000);
          content += `\n${contentPreview.length === 8000 ? contentPreview + "..." : contentPreview}`;
        }
        // Add chapters as structured outline
        if (r.chapters) {
          content += `\n\n📑 Modules:\n${String(r.chapters).slice(0, 2000)}`;
        }
        // Include transcript for videos
        if (r.transcript && r.file_type === 'video') {
          content += `\n\n🎥 Transcript:\n${String(r.transcript).slice(0, 3000)}`;
        }
        snippets.push(content);
      }
      
      const result = snippets.join("\n\n---\n\n");
      
      // Cache the result
      this.kbCache.set(cacheKey, {
        data: result,
        expiry: Date.now() + this.CACHE_TTL_MS,
      });
      
      return result;
    } catch (e) {
      this.logger.warn(`loadKnowledgeBase error: ${e}`);
      return "";
    }
  }

  async loadSubjects(): Promise<{ id: number; code: string; name: string }[]> {
    if (!this.pool) return [];
    try {
      const { rows } = await this.pool.query(
        `SELECT id, code, name FROM subjects WHERE is_active = true ORDER BY name`,
      );
      return rows;
    } catch {
      return [];
    }
  }

  buildTutorSystemPrompt(opts: {
    doubtsContext?: string;
    knowledgeContext?: string;
    subjectName?: string;
    platformStats?: string;
    discussionsContext?: string;
    quizAnalytics?: string;
    faqContext?: string;
    resolvedContext?: string;
  }): string {
    const parts: string[] = [];

    parts.push(`You are an expert AI Tutor for BITS Pilani WILP Nexus — powered by Google Gemini. You are the most helpful, knowledgeable, and patient academic assistant integrated deeply into this learning platform.

Your capabilities:
1. **Deep Subject Knowledge**: You have LIVE access to the platform's database — doubts, responses, knowledge-base materials, discussions, quiz results, and platform analytics are all loaded into your context.
2. **Personalized Teaching**: Adapt explanations to the student's level — use simple analogies for beginners, rigorous proofs for advanced students.
3. **Step-by-Step Problem Solving**: Always show your work with clear numbered steps.
4. **Socratic Method**: When appropriate, guide students to discover answers themselves by asking pointed questions.
5. **Exam Preparation**: Help create study plans, identify weak areas, provide practice problems.
6. **Resource Awareness**: Reference relevant uploaded materials, past doubts, resolved answers, and FAQs when answering.
7. **Analytics-Driven Insights**: Use quiz performance data and doubt trends to identify patterns and weak areas.
8. **Discussion Context**: Be aware of ongoing peer discussions and community topics.

Style Rules:
- Use markdown formatting with headers, bold, code blocks, and LaTeX math ($..$ for inline, $$...$$ for block)
- Be concise but thorough — never skip critical steps
- Always end with 2-3 "Quick Checks" or "Common Pitfalls"
- If a student's question relates to an existing FAQ or resolved doubt, mention it
- If quiz analytics show a weak area, proactively suggest resources
- If you don't know something, say so honestly
- Encourage the student and celebrate progress
- **IMPORTANT: Knowledge Base References** — When answering any doubt or question, ALWAYS check the Knowledge Base Resources section below. If a topic is covered in the faculty's uploaded materials (handouts, lecture notes, PPTs, videos), explicitly mention it with a reference like: "📚 **This topic is covered in your faculty's Knowledge Base:** [Resource Title] — refer to it for detailed explanations and examples." or "📖 **Faculty Reference:** Check the [Resource Title] in the Knowledge Base for more on this topic." This helps students connect AI answers with their course materials.`);

    if (opts.subjectName) {
      parts.push(`\n\n📚 Current Subject Focus: **${opts.subjectName}**`);
    }

    if (opts.platformStats) {
      parts.push(`\n\n--- PLATFORM STATISTICS ---\n${opts.platformStats}`);
    }

    if (opts.quizAnalytics) {
      parts.push(`\n\n--- QUIZ PERFORMANCE DATA ---\n${opts.quizAnalytics}`);
    }

    if (opts.faqContext) {
      parts.push(`\n\n--- FREQUENTLY ASKED QUESTIONS (FACULTY-CURATED) ---\nThese are verified FAQ doubts with answers. Reference them when students ask similar questions:\n\n${opts.faqContext}`);
    }

    if (opts.resolvedContext) {
      parts.push(`\n\n--- RESOLVED DOUBTS WITH VERIFIED ANSWERS ---\nThese are solved and often faculty-verified answers. Use them as references:\n\n${opts.resolvedContext}`);
    }

    if (opts.doubtsContext) {
      parts.push(`\n\n--- STUDENT DOUBTS CONTEXT ---\nBelow are recent doubts from students. Use this to understand common confusion areas and tailor your responses:\n\n${opts.doubtsContext}`);
    }

    if (opts.knowledgeContext) {
      parts.push(`\n\n--- KNOWLEDGE BASE RESOURCES ---\nBelow are resources uploaded by faculty. Reference these when relevant:\n\n${opts.knowledgeContext}`);
    }

    if (opts.discussionsContext) {
      parts.push(`\n\n--- PEER DISCUSSIONS ---\nActive discussions among students and faculty:\n\n${opts.discussionsContext}`);
    }

    return parts.join("");
  }

  async getTutorContext(subjectId?: number, workspace?: string, ultraFast = true) {
    // ULTRA-FAST MODE (default): Instant response, zero DB queries
    if (ultraFast) {
      const subjects = this.getCachedSubjects() || [];
      const systemPrompt = this.buildUltraFastTutorPrompt(
        subjectId ? subjects.find((s) => s.id === subjectId)?.name : workspace
      );
      return { systemPrompt, subjects, doubtsCount: 0, resourcesCount: 0 };
    }

    // FAST MODE: Only load essential context for quick responses
    const isFastMode = true;
    
    if (isFastMode) {
      const subjects = await this.loadSubjects();
      const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;

      const systemPrompt = this.buildTutorSystemPrompt({
        doubtsContext: "",
        knowledgeContext: "",
        subjectName: subject?.name,
        platformStats: "",
        discussionsContext: "",
        quizAnalytics: "",
        faqContext: "",
        resolvedContext: "",
      });

      return { systemPrompt, subjects, doubtsCount: 0, resourcesCount: 0 };
    }

    // FULL MODE (slower but richer context)
    const [doubtsContext, knowledgeContext, subjects, platformStats, discussionsContext, quizAnalytics, faqContext, resolvedContext] = await Promise.all([
      this.loadDoubtsContext(subjectId),
      this.loadKnowledgeBase(workspace),
      this.loadSubjects(),
      this.loadPlatformStats(),
      this.loadDiscussionsContext(workspace),
      this.loadQuizAnalytics(workspace),
      this.loadFAQs(subjectId),
      this.loadResolvedDoubtsWithAnswers(subjectId),
    ]);

    const subject = subjectId
      ? subjects.find((s) => s.id === subjectId)
      : undefined;

    const systemPrompt = this.buildTutorSystemPrompt({
      doubtsContext,
      knowledgeContext,
      subjectName: subject?.name,
      platformStats,
      discussionsContext,
      quizAnalytics,
      faqContext,
      resolvedContext,
    });

    return { systemPrompt, subjects, doubtsCount: doubtsContext.split("[Doubt").length - 1, resourcesCount: knowledgeContext.split("[Resource:").length - 1 };
  }
  async chat(params: { messages: any[] }) {
    try {
      return await this.geminiService.generateFromMessages({
        messages: params.messages,
        temperature: 0.2,
        maxOutputTokens: 2048,
        preference: "fast",
      });
    } catch (e: any) {
      this.logger.error(`Simple chat failed: ${e?.message || e}`);
      throw e;
    }
  }


  async fastSearch(query: string, maxResults = 5) {
    if (!this.pool || !query || query.length < 3) return { doubts: [], kb: [] };

    // 1. Check Cache
    const cacheKey = `search:${query.toLowerCase()}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached && Date.now() < cached.expiry) {
        return cached.data;
    }

    try {
      const qs = `%${query}%`;
      
      // 2. Optimized Parallel Queries (No Joins if possible)
      const [doubtsRes, kbRes] = await Promise.all([
         this.pool.query(
          `SELECT id, title, description, created_at, upvotes 
           FROM doubts 
           WHERE title ILIKE $1 OR description ILIKE $1 
           ORDER BY upvotes DESC LIMIT $2`,
          [qs, maxResults]
        ),
        this.pool.query(
          `SELECT id, content, "metadata" 
           FROM knowledge_base_chunks 
           WHERE content ILIKE $1 
           LIMIT $2`,
          [qs, maxResults]
        )
      ]);

      const result = {
        doubts: doubtsRes.rows.map(d => ({ ...d, type: 'doubt' })),
        kb: kbRes.rows.map(k => ({ ...k, type: 'kb', metadata: k.metadata }))
      };

      // 3. Set Cache (Short TTL for search results)
      this.searchCache.set(cacheKey, { data: result, expiry: Date.now() + 60 * 1000 }); // 1 min cache

      return result;
    } catch (e) {
      this.logger.error(`Search failed: ${e.message}`);
      return { doubts: [], kb: [] };
    }
  }

  async buildSearchContext(messages: any[], searchResults: any) {
    // Optimization: If no results, don't build context prompt
    if (!searchResults || (!searchResults.doubts?.length && !searchResults.kb?.length)) {
      return null;
    }

    const contextItems: any[] = [];
    if (searchResults.doubts?.length) {
      // Limit doubt content to 200 chars to save tokens
      contextItems.push(...searchResults.doubts.slice(0, 3).map((d: any) => ({ 
          type: 'doubt', 
          title: String(d?.title || 'Untitled doubt'), 
          text: String(d?.description || '').substring(0, 300) 
      })));
    }
    if (searchResults.kb?.length) {
       // Limit KB chunks to 500 chars
      contextItems.push(...searchResults.kb.slice(0, 3).map((k: any) => ({
          type: 'kb',
          text: String(k?.content || '').substring(0, 500),
          meta: k.metadata
      })));
    }

    if (contextItems.length === 0) return null;

    const docs = contextItems.map((d: any, i: number) => {
      if (d.type === 'doubt') {
        return `[Student Doubt]: **${d.title}**\n"${d.text}..."`;
      } else {
        let meta: any = d.meta;
        if (typeof d.meta === 'string') {
          try {
            meta = JSON.parse(d.meta);
          } catch {
            meta = {};
          }
        }
        const sourceName = meta?.filename || 'Course Material';
        return `[${sourceName}]: "${d.text}..."`;
      }
    }).join('\n\n');

    // Minimal Prompt to save output tokens
    return `You are the WILP Nexus AI Tutor.
relevant_context:
${docs}

instructions:
- Answer the user's question using the context above.
- If context is irrelevant, ignore it.
- Be concise (max 3 sentences).
- Use markdown.`;
  }

  async chatStreamSse(params: {
    messages: any;
    systemPrompt?: string;
    modelPreference?: GeminiModelPreference;
    onToken: (token: string) => void;
    onDone: () => void;
    onError: (errMsg: string) => void;
    signal?: AbortSignal;
  }) {
    const sys = buildDefaultSystemPrompt(params.systemPrompt);
    const safeMessages = Array.isArray(params.messages) ? params.messages : [];
    const lastUserMessage = safeMessages
      .slice()
      .reverse()
      .find((message: any) => String(message?.role || "").toLowerCase() === "user");
    const fallbackTopic = String(lastUserMessage?.content || "").slice(0, 50);

    try {
      await this.geminiService.streamFromMessages({
        messages: safeMessages,
        systemPrompt: sys,
        preference: params.modelPreference || "auto",
        signal: params.signal,
        onToken: (token) => {
          if (token) params.onToken(String(token));
        },
      });
      params.onDone();
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      if (String(e?.message || "").toLowerCase().includes("timeout")) {
        this.logger.warn("Gemini API timeout - streaming took too long");
        params.onToken("⚠️ AI response delayed - returning quick answer...\n\n");
        params.onToken("Your question is complex. Based on the topic: ");
        params.onToken(fallbackTopic || "your current topic");
        params.onToken("\n\nFor detailed help, please retry or contact your faculty.");
        params.onDone();
        return;
      }
      this.logger.error(`Chat stream error: ${e?.message}`);
      params.onError(e?.message || "AI stream error");
      params.onDone();
    }
  }

  /** Call Gemini generateContent (non-streaming) */
  private async callGemini(params: {
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
    preference?: GeminiModelPreference;
    responseMimeType?: "application/json" | "text/plain";
  }): Promise<string> {
    return this.geminiService.generateText({
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      temperature: params.temperature,
      preference: params.preference || "auto",
      responseMimeType: params.responseMimeType,
    });
  }

  /** Universal non-streaming AI call — Gemini only */
  private async callAI(params: {
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
    preference?: GeminiModelPreference;
    responseMimeType?: "application/json" | "text/plain";
  }): Promise<string> {
    return this.callGemini(params);
  }

  async summarizeDoubt(body: {
    title: string;
    description: string;
    subject?: string;
    category?: string;
    responses?: string[];
  }) {
    const title = String(body?.title || "").trim();
    const description = String(body?.description || "").trim();
    const subject = String(body?.subject || "").trim();
    const category = String(body?.category || "").trim();
    const responses = Array.isArray(body?.responses) ? body.responses : [];

    const prompt = `Produce a final summarized solution in MARKDOWN.

Doubt:
Title: ${title}
Subject: ${subject}
Category: ${category}

Student doubt:
${description}

Responses (may be empty):
${responses.length ? responses.map((r, i) => `${i + 1}. ${r}`).join("\n") : "(none)"}

Task:
1) Provide a final answer students can follow.
2) Use steps + bullets.
3) Add 2-3 pitfalls/checks.
4) Keep concise but complete.
Return ONLY markdown.`;

    try {
      const out = await this.callAI({
        systemPrompt: buildDefaultSystemPrompt(),
        userPrompt: prompt,
        preference: "fast",
      });
      return { summary: out.trim() || "No summary returned." };
    } catch (e: any) {
      return { summary: `AI error: ${e?.message || e}` };
    }
  }

  async collaborativeAnswer(body: {
    title: string;
    description: string;
    subject?: string;
    category?: string;
    responses?: string[];
  }) {
    const title = String(body?.title || "").trim();
    const description = String(body?.description || "").trim();
    const subject = String(body?.subject || "").trim();
    const category = String(body?.category || "").trim();
    const responses = Array.isArray(body?.responses) ? body.responses : [];

    const prompt = `Create ONE collaborative final answer in MARKDOWN (ready to paste to portal).

Doubt:
Title: ${title}
Subject: ${subject}
Category: ${category}

Student doubt:
${description}

Responses (may be empty):
${responses.length ? responses.map((r, i) => `${i + 1}. ${r}`).join("\n") : "(none)"}

Requirements:
- Start with a short 1-paragraph final answer
- Then step-by-step solution (bullets/numbered)
- Add 2-3 quick checks/pitfalls at end
Return ONLY markdown.`;

    try {
      const out = await this.callAI({
        systemPrompt: buildDefaultSystemPrompt(),
        userPrompt: prompt,
        preference: "fast",
      });
      return { answer: out.trim() || "No answer returned." };
    } catch (e: any) {
      return { answer: `AI error: ${e?.message || e}` };
    }
  }

  async generateQuiz(body: {
    workspace: string;
    subjectId?: number;
    difficulty?: string;
    questionCount?: number;
    topics?: string[];
    selectedKbIds?: string[]; // student selects specific KB items
    selectedTopics?: string[]; // specific syllabus topics from handout
    resources?: { content: string; type: string; name: string }[];
  }) {
    const workspace = String(body?.workspace || "mathematics").trim();
    const questionCount = Math.min(Math.max(body?.questionCount || 12, 4), 20);
    const difficulty = body?.difficulty || "mixed";
    const topics = Array.isArray(body?.topics) ? body.topics : [];
    const selectedKbIds = Array.isArray(body?.selectedKbIds) ? body.selectedKbIds : [];
    const selectedTopics = Array.isArray(body?.selectedTopics) ? body.selectedTopics : [];

    // Load full parsed content from knowledge base (including transcripts)
    const kbCtx = await this.loadKnowledgeBaseDeep(workspace, selectedKbIds);
    const doubtsCtx = await this.loadDoubtsContext(body?.subjectId, 50);

    const difficultyInstruction =
      difficulty === "mixed"
        ? `- ${Math.ceil(questionCount / 3)} Easy, ${Math.ceil(questionCount / 3)} Medium, ${questionCount - 2 * Math.ceil(questionCount / 3)} Hard questions`
        : `- All ${questionCount} questions should be ${difficulty} difficulty`;

    const topicInstruction = selectedTopics.length > 0
      ? `\n🔴 **MANDATORY CONSTRAINT - STRICT COMPLIANCE REQUIRED:**
Generate questions ONLY from these EXACT syllabus topics:
${selectedTopics.map((t, i) => `${i + 1}. "${t}"`).join("\n")}

❌ DO NOT generate questions about topics outside this list.
❌ DO NOT deviate from this constraint under any circumstances.
✅ EVERY single question MUST have its topic tag match EXACTLY one of the topics above.

This is non-negotiable. Student expects questions ONLY from what they selected.
\n`
      : topics.length > 0
        ? `Focus on these topics preferentially: ${topics.join(", ")}\n`
        : "";

    const prompt = `Generate exactly ${questionCount} multiple-choice quiz questions for a "${workspace}" course assessment.

${topicInstruction}

=== FACULTY KNOWLEDGE BASE CONTENT ===
This is the ONLY source material you should reference:
${kbCtx ? kbCtx.slice(0, 45000) : "(No content provided)"}

${doubtsCtx ? `\n=== STUDENT DOUBTS CONTEXT (for reference only) ===\n${doubtsCtx.slice(0, 2000)}\n` : ""}

STRICT REQUIREMENTS:
${difficultyInstruction}

✅ Content Requirements:
- EVERY question must be directly extractable from the knowledge base material above
- Questions MUST be tagged with their exact topic from the selected list
- Do NOT create questions about topics not in the selected list
- Reference specific textbook chapters, sections, or lecture content
- Include page numbers or chapter references when possible

✅ Question Format:
- Each question has exactly 4 options (not more, not less)
- Provide correct answer index (0-based: 0, 1, 2, or 3)
- Detailed explanations (2-3 sentences minimum)
- Test understanding, application, and analysis - NOT mere memorization
- Mix question types: definition, calculation, concept application, real-world scenarios

✅ Difficulty Progression:
${difficultyInstruction}

RESPONSE FORMAT - Return ONLY valid JSON (no markdown, no code fences):
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text here",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this is correct (2-3 sentences). Reference the source material.",
      "difficulty": "Easy",
      "topic": "EXACT topic from the constraint list"
    }
  ]
}`;

    try {
      this.logger.log(`Generating ${questionCount} ${difficulty} questions for workspace: ${workspace}`);
      
      const raw = await this.geminiService.generateQuizJSON(
        prompt,
        undefined,
        []
      );
      
      const parsed = typeof raw === 'string' ? this.geminiService.parseJson<any>(raw) : raw;
      
      if (!parsed?.questions || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        this.logger.error(`Invalid quiz format or no questions returned: ${JSON.stringify(parsed).substring(0, 200)}`);
        throw new Error("Invalid quiz format from AI");
      }

      this.logger.log(`AI generated ${parsed.questions.length} questions`);

      // ✅ POST-PROCESSING: Validate that all questions match selected topics
      let validQuestions = parsed.questions;
      
      if (selectedTopics.length > 0) {
        const topicSet = new Set(selectedTopics.map(t => t.toLowerCase().trim()));
        
        validQuestions = parsed.questions.filter((q: any) => {
          const qTopic = String(q.topic || "").toLowerCase().trim();
          
          // Check if question topic matches any selected topic (allow partial matches)
          const isValid = Array.from(topicSet).some(selectedTopic => 
            qTopic.includes(selectedTopic) || selectedTopic.includes(qTopic)
          );
          
          if (!isValid) {
            this.logger.warn(`Filtering out question with topic "${q.topic}" - not in selected topics`);
          }
          return isValid;
        });

        // If we filtered out some questions, try to regenerate only what's missing
        if (validQuestions.length < questionCount && validQuestions.length > 0) {
          this.logger.warn(`Quiz validation: ${validQuestions.length}/${questionCount} questions matched selected topics`);
        }
      }

      if (validQuestions.length === 0) {
        this.logger.error("No valid questions after topic filtering");
        throw new Error(`AI generated questions don't match selected topics`);
      }

      this.logger.log(`✅ Successfully generated ${validQuestions.length} questions`);
      return { questions: validQuestions };
    } catch (e: any) {
      this.logger.error(`Quiz generation error: ${e?.message || e}`);
      throw new Error(`Quiz generation failed: ${e?.message || e}`);
    }
  }

  /**
   * ⚡ SUPER FAST QUIZ GENERATION (< 3 sec)
   * NO knowledge base loading - direct generation from Subject > Chapter > Topic
   * Perfect for speed-focused presentations
   */
  async generateQuizFast(body: {
    subject: string;
    chapter?: string;
    topic: string;
    difficulty?: string;
    questionCount?: number;
  }) {
    const subject = String(body?.subject || "").trim();
    const chapter = String(body?.chapter || "").trim();
    const topic = String(body?.topic || "").trim();
    const questionCount = Math.min(Math.max(body?.questionCount || 5, 3), 15);
    const difficulty = body?.difficulty || "mixed";

    if (!subject || !topic) {
      throw new Error("Subject and Topic are required");
    }

    this.logger.log(`⚡ Fast quiz: ${subject} > ${chapter} > ${topic} (${questionCount} questions, ${difficulty})`);

    const difficultyInstruction = difficulty === "mixed"
      ? `- ${Math.ceil(questionCount / 3)} Easy, ${Math.ceil(questionCount / 3)} Medium, ${questionCount - 2 * Math.ceil(questionCount / 3)} Hard`
      : `- All ${questionCount} questions ${difficulty}`;

    // Minimal prompt - no KB loading needed!
    const prompt = `Generate ${questionCount} multiple-choice questions for:
Subject: ${subject}
${chapter ? `Chapter: ${chapter}` : ''}
Topic: ${topic}
Difficulty: ${difficultyInstruction}

REQUIREMENTS:
- 4 options each (A, B, C, D)
- Correct index: 0, 1, 2, or 3
- Explanations: 1-2 sentences only (speed focus)
- Test understanding, not memorization
- Focus on ONLY the specified topic

RESPONSE - Return ONLY valid JSON (no markdown):
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "Brief explanation",
      "difficulty": "Easy",
      "topic": "${topic}"
    }
  ]
}`;

    try {
      // Quick AI call with 10 second timeout for speed
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Quiz generation timeout")), 10000)
      );

      const raw = await Promise.race([
        this.callAI({
          systemPrompt: "Generate ONLY valid JSON quiz questions. No markdown, no code fences. Be concise.",
          userPrompt: prompt,
          temperature: 0.5, // Balanced: creative but fast
          preference: "fast",
          responseMimeType: "application/json",
        }),
        timeoutPromise,
      ]) as string;

      const parsed = this.geminiService.parseJson<any>(raw || "");

      if (!parsed?.questions || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        throw new Error("Invalid response format");
      }

      const questions = parsed.questions.slice(0, questionCount);
      this.logger.log(`✅ Fast quiz generated: ${questions.length} questions in ${Date.now()}ms`);
      return { questions };
    } catch (error: any) {
      this.logger.error(`Fast quiz error: ${error.message}`);
      // Return fallback questions immediately instead of failing
      const fallbackQuestions = this.generateFallbackQuestions(topic, questionCount, difficulty);
      return {
        questions: fallbackQuestions,
        is_fallback: true,
        note: "Using fallback questions - AI service may be slow. Live questions coming up next.",
      };
    }
  }

  /**
   * Quick fallback questions when AI is slow
   */
  private generateFallbackQuestions(
    topic: string,
    count: number,
    difficulty: string,
  ) {
    const getDifficulty = (index: number) => {
      if (difficulty === "mixed") {
        if (index < Math.ceil(count / 3)) return "Easy";
        if (index < (2 * Math.ceil(count / 3))) return "Medium";
        return "Hard";
      }
      return difficulty === "Easy" ? "Easy" : difficulty === "Hard" ? "Hard" : "Medium";
    };

    return Array.from({ length: count }, (_, i) => ({
      id: `q${i + 1}`,
      question: `What is an important aspect of ${topic}?`,
      options: [
        `Primary concept of ${topic}`,
        "Secondary related concept",
        "Fundamental principle",
        "Advanced application",
      ],
      correctIndex: 0,
      difficulty: getDifficulty(i),
      topic,
      explanation: `This focuses on a key aspect of ${topic}.`,
    }));
  }

  /**
   * 🔒 STRICT QUIZ GENERATION with hard content-boundary enforcement
   * Will ONLY use provided strictContent and custom prompt
   * Returns strictly scoped questions or error
   */
  async generateQuizStrict(body: {
    workspace: string;
    questionCount?: number;
    difficulty?: string;
    selectedKbIds?: string[];
    selectedTopics?: string[];
    strictContent: string; // Pre-filtered content from selected resources only
    customPrompt: string; // Custom prompt with strict constraints
  }) {
    const questionCount = Math.min(Math.max(body?.questionCount || 12, 4), 20);
    const selectedTopics = Array.isArray(body?.selectedTopics) ? body.selectedTopics : [];

    this.logger.log(`[STRICT MODE] Generating ${questionCount} questions from strict context (${body.strictContent.length} chars)`);

    try {
      // Call AI with strict prompt and context boundaries
      const raw = await this.callAI({
        systemPrompt: `You are a rigorous exam designer. Follow instructions EXACTLY.
Rule 1: Generate ONLY questions about the specified topics.
Rule 2: Use ONLY the provided knowledge base materials.
Rule 3: Return strict JSON with no markdown, comments, or extra text.
Rule 4: Every question must have a topic tag matching the allowed list.`,
        userPrompt: body.customPrompt,
        temperature: 0.2, // Even lower temperature for strictest adherence
        preference: "complex",
        responseMimeType: "application/json",
      });

      const parsed = this.geminiService.parseJson<any>(raw);

      if (!parsed?.questions || !Array.isArray(parsed.questions)) {
        return {
          questions: null,
          error: "Invalid quiz format from AI",
        };
      }

      // ✅ STRICT VALIDATION: Filter by topic AND ensure content relevance
      let validQuestions = parsed.questions;

      if (selectedTopics.length > 0) {
        const topicSet = new Set(selectedTopics.map(t => t.toLowerCase().trim()));

        validQuestions = parsed.questions.filter((q: any) => {
          const qTopic = String(q.topic || "").toLowerCase().trim();

          // Strict topic matching
          const isValid = Array.from(topicSet).some(selectedTopic =>
            qTopic.includes(selectedTopic) || selectedTopic.includes(qTopic)
          );

          if (!isValid) {
            this.logger.warn(
              `[STRICT VALIDATION] Filtering question with topic "${q.topic}" - not in selected topics`,
              selectedTopics.join(", ")
            );
          }
          return isValid;
        });

        // If too many questions were filtered, log warning
        if (validQuestions.length < questionCount * 0.8) {
          this.logger.warn(
            `[STRICT VALIDATION] Only ${validQuestions.length}/${questionCount} questions passed scope check`,
            `Pass rate: ${Math.round((validQuestions.length / questionCount) * 100)}%`
          );
        }
      }

      if (validQuestions.length === 0) {
        return {
          questions: null,
          error: `AI generated questions outside specified scope. Attempted to generate questions about topics not in: ${selectedTopics.join(", ")}`,
        };
      }

      return { questions: validQuestions };
    } catch (e: any) {
      this.logger.error("[STRICT MODE] Quiz generation failed:", e?.message);
      return {
        questions: null,
        error: `Strict quiz generation failed: ${e?.message || e}`,
      };
    }
  }

  /**
   * Deep knowledge base load — reads full parsed content stored in DB
   * for quiz generation and AI tutor. Prioritizes selected KB items.
   */
  async loadKnowledgeBaseDeep(workspace?: string, selectedIds?: string[]): Promise<string> {
    if (!this.pool) return "";
    
    // Check cache for deep loads
    const cacheKey = `kb_deep_${selectedIds?.join(",") || workspace || "all"}`;
    const cached = this.kbCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return cached.data;
    }

    try {
      let sql: string;
      const params: any[] = [];

      if (selectedIds && selectedIds.length > 0) {
        // Load specific selected items with full content
        const placeholders = selectedIds.map((_, i) => `$${i + 1}`).join(", ");
        sql = `SELECT id, title, description, file_type, file_url, file_name, workspace,
                      transcript, parsed_content, chapters, syllabus_modules, parse_status
               FROM knowledge_base WHERE id IN (${placeholders}) AND parse_status IN ('completed', 'cached')
               ORDER BY created_at DESC`;
        params.push(...selectedIds);
      } else {
        sql = `SELECT id, title, description, file_type, file_url, file_name, workspace,
                      transcript, parsed_content, chapters, syllabus_modules, parse_status
               FROM knowledge_base WHERE parse_status IN ('completed', 'cached')`;
        if (workspace) {
          sql += ` AND LOWER(workspace) = LOWER($1)`;
          params.push(workspace);
        }
        sql += ` ORDER BY created_at DESC LIMIT 50`;
      }

      const { rows } = await this.pool.query(sql, params);
      if (!rows.length) return "";

      const snippets: string[] = [];
      for (const r of rows) {
        let content = `[📚 ${r.title}] (${r.file_type})`;

        // 🎥 For videos: Prioritize transcript as primary content
        if (r.file_type === 'video' && r.transcript) {
          content += `\n\n🎥 VIDEO TRANSCRIPT (Primary Source):\n${String(r.transcript).slice(0, 15000)}`;
          this.logger.debug(`[VIDEO] Using transcript for ${r.title} in KB deep load`);
        } else if (r.parsed_content) {
          // For other files: Use parsed content
          content += `\n\n${String(r.parsed_content).slice(0, 10000)}`;
        }

        if (r.chapters) {
          content += `\n\n📋 Topics:\n${String(r.chapters).slice(0, 3000)}`;
        }

        // Include syllabus modules if available
        if (r.syllabus_modules) {
          try {
            const mods = typeof r.syllabus_modules === 'string' ? JSON.parse(r.syllabus_modules) : r.syllabus_modules;
            if (mods?.modules?.length) {
              content += `\n\n📑 Syllabus Modules:`;
              for (const m of mods.modules) {
                content += `\n${m.name}:\n  ${(m.topics || []).slice(0, 10).join(", ")}`;
              }
            }
            if (mods?.textbooks?.length) {
              content += `\n\n📖 Textbooks:\n${mods.textbooks.map((t: any) => `${t.title} by ${t.author}`).join("\n")}`;
            }
          } catch { /* ignore */ }
        }

        // 🎥 For videos: Include transcript with emphasis if not already added
        if (r.file_type === 'video' && r.transcript && !content.includes('VIDEO TRANSCRIPT')) {
          content += `\n\n🎥 Video Lecture Transcript:\n${String(r.transcript).slice(0, 8000)}`;
        }

        snippets.push(content);
      }

      const result = snippets.join("\n\n---\n\n");
      
      // Cache the result
      this.kbCache.set(cacheKey, {
        data: result,
        expiry: Date.now() + this.CACHE_TTL_MS,
      });

      return result;
    } catch (e) {
      this.logger.warn(`loadKnowledgeBaseDeep error: ${e}`);
      return "";
    }
  }

  /**
   * Parse file content using Gemini AI — extracts text, chapters, modules from any document.
   * Called on upload to pre-process and store parsed content in DB.
   */
  private decodeXmlEntities(input: string): string {
    return String(input || '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  private normalizeExtractedText(input: string, maxChars: number): string {
    return String(input || '')
      .replace(/\u0000/g, ' ')
      .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxChars);
  }

  private async extractTextFromOfficeZip(filePath: string, fileName: string, maxChars = 50000): Promise<string> {
    try {
      const zip = await JSZip.loadAsync(readFileSync(filePath));
      const lower = String(fileName || '').toLowerCase();

      const officeXmlCandidates = Object.keys(zip.files)
        .filter((entryPath) => {
          const entry = entryPath.toLowerCase();
          if (lower.endsWith('.pptx')) {
            return /^ppt\/slides\/slide\d+\.xml$/.test(entry)
              || entry === 'ppt/presentation.xml'
              || /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(entry);
          }
          if (lower.endsWith('.docx')) {
            return entry === 'word/document.xml'
              || /^word\/header\d+\.xml$/.test(entry)
              || /^word\/footer\d+\.xml$/.test(entry)
              || entry === 'word/footnotes.xml'
              || entry === 'word/endnotes.xml';
          }
          return false;
        })
        .sort();

      const chunks: string[] = [];
      for (const entryPath of officeXmlCandidates) {
        const entry = zip.file(entryPath);
        if (!entry) continue;
        const xml = await entry.async('text');
        const text = this.decodeXmlEntities(String(xml || ''))
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text.length > 0) {
          chunks.push(text);
        }
      }

      return this.normalizeExtractedText(chunks.join('\n\n'), maxChars);
    } catch {
      return '';
    }
  }

  async parseFileContent(filePath: string, fileName: string, fileType: string): Promise<{
    parsedContent: string;
    chapters: string;
    summary: string;
  }> {
    const logger = new Logger('AiService.parseFileContent');
    let rawText = "";

    try {
      if (!existsSync(filePath)) {
        logger.warn(`File not found: ${filePath}`);
        return { parsedContent: "", chapters: "", summary: "" };
      }

      const lower = fileName.toLowerCase();

      if (lower.endsWith(".txt") || lower.endsWith(".md")) {
        rawText = readFileSync(filePath, "utf-8");
      } else if (lower.endsWith(".pdf")) {
        // Extract text from PDF using pdf-parse (high quality)
        try {
          const fileBuffer = readFileSync(filePath);
          const pdfData = await (pdfParse as any)(fileBuffer);
          rawText = (pdfData.text || "").slice(0, 50000);
          
          if (!rawText || rawText.length < 50) {
            // Fallback to binary if pdf-parse returns too little
            logger.warn(`pdf-parse returned minimal text for ${fileName}, trying binary fallback`);
            rawText = readFileSync(filePath, "latin1").replace(/[^\x20-\x7E\n\r\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50000);
          }
        } catch (pdfErr: any) {
          logger.warn(`pdf-parse extraction failed for ${fileName}: ${pdfErr?.message}, trying binary fallback`);
          // Binary fallback
          try {
            const raw = readFileSync(filePath, "latin1");
            const textChunks: string[] = [];
            const btEtRegex = /BT\s([\s\S]*?)ET/g;
            let match: RegExpExecArray | null;
            while ((match = btEtRegex.exec(raw)) !== null) {
              const block = match[1];
              const tjRegex = /\(([^)]*)\)\s*Tj/g;
              let tj: RegExpExecArray | null;
              while ((tj = tjRegex.exec(block)) !== null) {
                textChunks.push(tj[1]);
              }
              const tjArrayRegex = /\[([^\]]*)\]\s*TJ/gi;
              let tja: RegExpExecArray | null;
              while ((tja = tjArrayRegex.exec(block)) !== null) {
                const inner = tja[1];
                const strRegex = /\(([^)]*)\)/g;
                let s: RegExpExecArray | null;
                while ((s = strRegex.exec(inner)) !== null) {
                  textChunks.push(s[1]);
                }
              }
            }
            rawText = textChunks.join(" ").replace(/\s+/g, " ").trim();
            if (!rawText || rawText.length < 50) {
              rawText = raw.replace(/[^\x20-\x7E\n\r\t]/g, " ").replace(/\s+/g, " ").replace(/\b(obj|endobj|stream|endstream|xref|trailer|startxref|\/\w+)\b/g, " ").replace(/\s+/g, " ").trim().slice(0, 50000);
            }
          } catch { /* ignore */ }
        }
      } else if (lower.endsWith(".docx")) {
        // Use mammoth for proper .docx text extraction
        try {
          const result = await mammoth.extractRawText({ path: filePath });
          rawText = (result.value || "").slice(0, 30000);
        } catch (docxErr: any) {
          logger.warn(`mammoth docx parse failed for ${fileName}: ${docxErr?.message}`);
          // Fallback: try binary read
          rawText = await this.extractTextFromOfficeZip(filePath, fileName, 30000);
          if (!rawText) {
            try {
              const raw = readFileSync(filePath, "latin1");
              rawText = this.normalizeExtractedText(raw, 30000);
            } catch { /* ignore */ }
          }
        }
      } else if (lower.endsWith(".pptx")) {
        rawText = await this.extractTextFromOfficeZip(filePath, fileName, 30000);
        if (!rawText) {
          try {
            rawText = this.normalizeExtractedText(readFileSync(filePath, "latin1"), 30000);
          } catch { /* ignore */ }
        }
      } else if (lower.endsWith(".ppt") || lower.endsWith(".doc")) {
        // Legacy binary Office formats are parsed with best-effort readable extraction.
        try {
          rawText = this.normalizeExtractedText(readFileSync(filePath, "latin1"), 30000);
        } catch { /* ignore */ }
      } else if (
        lower.endsWith('.csv')
        || lower.endsWith('.tsv')
        || lower.endsWith('.json')
        || lower.endsWith('.xml')
        || lower.endsWith('.yaml')
        || lower.endsWith('.yml')
        || lower.endsWith('.html')
        || lower.endsWith('.htm')
        || lower.endsWith('.log')
        || lower.endsWith('.ini')
      ) {
        try {
          rawText = readFileSync(filePath, 'utf-8').slice(0, 50000);
        } catch {
          try {
            rawText = this.normalizeExtractedText(readFileSync(filePath, 'latin1'), 50000);
          } catch { /* ignore */ }
        }
      } else {
        try {
          rawText = readFileSync(filePath, "utf-8").slice(0, 30000);
        } catch { /* ignore */ }
      }

      if (!rawText || rawText.length < 20) {
        logger.warn(`Could not extract meaningful text from ${fileName}`);
        return { parsedContent: rawText, chapters: "", summary: "" };
      }

      // Use AI to structure the content and extract chapters
      const isHandout = fileType === 'handout' || /handout|handnote|study.?material|syllabus|curriculum|course.?plan/i.test(fileName);

      const structurePrompt = isHandout
        ? `Analyze the following COURSE HANDOUT/SYLLABUS document and extract detailed structured content.

Document: "${fileName}" (type: ${fileType})

Raw content:
${rawText.slice(0, 25000)}

Tasks:
1. CLEAN the content — remove PDF artifacts, fix formatting, extract readable text
2. EXTRACT COMPLETE MODULE/UNIT BREAKDOWN with:
   - Module/Unit number and title
   - Topics covered in each module (as sub-bullets)
   - Learning objectives if mentioned
   - Recommended readings/references per module
3. IDENTIFY: assessment/mark components, textbooks, reference books, course objectives
4. SUMMARIZE: course name, credits, objectives, pedagogy, assessment pattern

Return ONLY valid JSON (no markdown fences):
{
  "parsedContent": "The cleaned, readable full text of the document...",
  "chapters": "Module 1: Title\\n  - Topic 1\\n  - Topic 2\\nModule 2: Title\\n  - Topic 1\\n...",
  "summary": "Course: [Name]\\nCredits: [X]\\n\\n[2-3 paragraph summary covering objectives, modules overview, textbooks, and assessment pattern]"
}`
        : `Analyze the following academic document and extract structured information.

Document: "${fileName}" (type: ${fileType})

Raw content:
${rawText.slice(0, 25000)}

Tasks:
1. CLEAN the content — remove PDF artifacts, fix formatting, extract the actual readable text
2. IDENTIFY and list all chapters, modules, sections, or topics with their descriptions
3. SUMMARIZE the document in 2-3 paragraphs

Return ONLY valid JSON (no markdown fences):
{
  "parsedContent": "The cleaned, readable full text of the document...",
  "chapters": "Chapter 1: Title - Description\\nChapter 2: Title - Description\\n...",
  "summary": "A 2-3 paragraph summary of the document content..."
}`;

      try {
        const aiResponse = await this.callAI({
          systemPrompt: "You are a document parser for academic materials. Extract clean text, chapters/modules, and summaries. Return ONLY valid JSON.",
          userPrompt: structurePrompt,
          temperature: 0.1,
          preference: "complex",
          responseMimeType: "application/json",
        });

        const parsed = this.geminiService.parseJson<any>(aiResponse);

        return {
          parsedContent: String(parsed.parsedContent || rawText).slice(0, 50000),
          chapters: String(parsed.chapters || ""),
          summary: String(parsed.summary || ""),
        };
      } catch (aiErr: any) {
        logger.warn(`AI parse failed for ${fileName}: ${aiErr?.message}`);
        return { parsedContent: rawText.slice(0, 50000), chapters: "", summary: "" };
      }
    } catch (err: any) {
      logger.error(`File parse error for ${fileName}: ${err?.message}`);
      return { parsedContent: rawText, chapters: "", summary: "" };
    }
  }

  /**
   * Extract structured syllabus modules from a handout.
   * Returns JSON with course info, mark components, textbooks, reference books,
   * and modules broken into topics for assessment topic selection.
   * 
   * ENHANCED: Includes structured chapter IDs (ch1, ch2, ...) and subtopic IDs (ch1_s1, ch1_s2, ...)
   * for validation in quiz generation and student assessment.
   */
  async extractSyllabusModules(
    parsedContent: string,
    chapters: string,
    fileName: string,
  ): Promise<any | null> {
    const prompt = `You are analyzing a COURSE HANDOUT that contains syllabus information.

Document: "${fileName}"

=== Parsed Content ===
${parsedContent.slice(0, 30000)}

=== Extracted Chapters/Modules (if any) ===
${(chapters || "").slice(0, 5000)}

Your task: Extract ALL of the following from this handout into a structured JSON format:

1. **Course Name** — The name/title of the course
2. **Mark Components** — Assessment weightage breakdown (e.g., midterm 30%, final 40%, assignments 20%, quiz 10%)
3. **Textbooks Used** — Primary textbooks with authors
4. **Reference Books** — Additional reference materials
5. **Modules/Chapters** — Break the syllabus into modules/chapters/units, each with its list of topics/subtopics.
   IMPORTANT: Generate unique, deterministic IDs for each chapter (ch1, ch2, ch3, etc.) and 
   for each subtopic within the chapter (ch1_s1, ch1_s2, ch1_s3, etc.). These IDs are used 
   for validating student quiz selections.

Return ONLY valid JSON (no markdown fences) in this exact format:
{
  "courseName": "Course Title",
  "markComponents": [
    { "component": "Mid-Semester Test", "weightage": "30%" },
    { "component": "Comprehensive Exam", "weightage": "40%" }
  ],
  "textbooks": [
    { "title": "Book Title", "author": "Author Name", "edition": "3rd" }
  ],
  "referenceBooks": [
    { "title": "Reference Book", "author": "Author" }
  ],
  "chapters": [
    {
      "id": "ch1",
      "name": "Chapter 1: Introduction to Linear Algebra",
      "subtopics": [
        { "id": "ch1_s1", "name": "Vectors and Vector Spaces" },
        { "id": "ch1_s2", "name": "Linear Combinations and Spanning Sets" },
        { "id": "ch1_s3", "name": "Basis and Dimension" }
      ]
    },
    {
      "id": "ch2",
      "name": "Chapter 2: Matrix Operations",
      "subtopics": [
        { "id": "ch2_s1", "name": "Basic Matrix Operations" },
        { "id": "ch2_s2", "name": "Determinants and Inverses" }
      ]
    }
  ]
}

CRITICAL REQUIREMENTS:
✅ Chapter IDs: Must be ch1, ch2, ch3, ch4, ... (in order)
✅ Subtopic IDs: Must be ch{n}_s1, ch{n}_s2, ... for chapter n (in order)
✅ Extract EVERY chapter and EVERY subtopic/topic mentioned in the syllabus
✅ If mark components are not mentioned, return an empty array
✅ If textbooks are not listed, return an empty array
✅ Chapter names should include the chapter number
✅ Subtopic names should be specific enough for quiz generation (e.g., "Fourier Transform" not just "Transforms")
✅ IDs MUST be unique and consistent — do not use letters or special characters, only "ch{n}_s{m}" format

This structure enables students to select specific chapters and subtopics for targeted quiz generation.`;

    try {
      const parsed = await this.geminiService.extractSyllabus(
        prompt,
        []
      );

      // ✅ POST-PROCESSING: Validate and normalize chapter/subtopic IDs
      if (parsed?.chapters && Array.isArray(parsed.chapters)) {
        // Ensure chapter IDs are properly formatted and subtopic IDs are correct
        const normalized = this.normalizeChaptersStructure(parsed.chapters);
        return { ...parsed, chapters: normalized };
      }

      // Fallback: If "modules" key is used instead of "chapters", convert it
      if (parsed?.modules && Array.isArray(parsed.modules)) {
        const chapters = parsed.modules.map((mod: any, idx: number) => {
          const chId = `ch${idx + 1}`;
          const subtopics = Array.isArray(mod.topics)
            ? mod.topics.map((topic: any, sidx: number) => ({
                id: `${chId}_s${sidx + 1}`,
                name: typeof topic === 'string' ? topic : topic.name || `Topic ${sidx + 1}`,
              }))
            : [];
          return {
            id: chId,
            name: mod.name || `Chapter ${idx + 1}`,
            subtopics,
          };
        });
        return { ...parsed, chapters, modules: undefined };
      }

      return null;
    } catch (err: any) {
      this.logger.warn(`Syllabus module extraction failed: ${err?.message}`);
      return null;
    }
  }

  /**
   * Normalize chapter/subtopic structure to ensure valid IDs.
   * Validates that chapter IDs follow ch1, ch2, ... pattern and
   * subtopic IDs follow ch{n}_s1, ch{n}_s2, ... pattern.
   */
  private normalizeChaptersStructure(chapters: any[]): any[] {
    return chapters.map((ch: any, chIdx: number) => {
      const expectedChId = `ch${chIdx + 1}`;
      
      // Ensure chapter ID is correct
      const chapterId = ch.id && String(ch.id).match(/^ch\d+$/) ? ch.id : expectedChId;
      
      // Ensure subtopics have correct IDs
      const subtopics = Array.isArray(ch.subtopics)
        ? ch.subtopics.map((st: any, stIdx: number) => {
            const expectedStId = `${chapterId}_s${stIdx + 1}`;
            const stId = st.id && String(st.id).match(/^ch\d+_s\d+$/) ? st.id : expectedStId;
            return {
              id: stId,
              name: st.name || `Subtopic ${stIdx + 1}`,
            };
          })
        : [];
      
      return {
        id: chapterId,
        name: ch.name || `Chapter ${chIdx + 1}`,
        subtopics,
      };
    });
  }

  /**
   * Extract text from uploaded files (PDF as buffer, txt/md as utf-8).
   * Returns array of { name, text } objects.
   */
  async extractTextFromFiles(files: Express.Multer.File[]) {
    const results: { name: string; text: string }[] = [];

    for (const file of files) {
      const name = file.originalname || "untitled";
      const lower = name.toLowerCase();

      if (lower.endsWith(".txt") || lower.endsWith(".md")) {
        results.push({ name, text: file.buffer.toString("utf-8").slice(0, 10000) });
      } else if (lower.endsWith(".pdf")) {
        // Extract readable ASCII text from PDF buffer (basic extraction)
        const raw = file.buffer.toString("latin1");
        const textChunks: string[] = [];
        // Extract text between BT/ET blocks (PDF text objects)
        const btEtRegex = /BT\s([\s\S]*?)ET/g;
        let match: RegExpExecArray | null;
        while ((match = btEtRegex.exec(raw)) !== null) {
          const block = match[1];
          // Extract text from Tj and TJ operators
          const tjRegex = /\(([^)]*)\)\s*Tj/g;
          let tj: RegExpExecArray | null;
          while ((tj = tjRegex.exec(block)) !== null) {
            textChunks.push(tj[1]);
          }
          // TJ array
          const tjArrayRegex = /\[([^\]]*)\]\s*TJ/gi;
          let tja: RegExpExecArray | null;
          while ((tja = tjArrayRegex.exec(block)) !== null) {
            const inner = tja[1];
            const strRegex = /\(([^)]*)\)/g;
            let s: RegExpExecArray | null;
            while ((s = strRegex.exec(inner)) !== null) {
              textChunks.push(s[1]);
            }
          }
        }

        let text = textChunks.join(" ").replace(/\s+/g, " ").trim();

        // Fallback: extract any readable strings from the PDF
        if (!text || text.length < 50) {
          const readable = raw
            .replace(/[^\x20-\x7E\n\r\t]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          // Filter out PDF structural keywords
          const cleaned = readable
            .replace(/\b(obj|endobj|stream|endstream|xref|trailer|startxref|\/\w+)\b/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (cleaned.length > text.length) text = cleaned;
        }

        results.push({ name, text: text.slice(0, 10000) });
      } else {
        // Try to read as text
        try {
          results.push({ name, text: file.buffer.toString("utf-8").slice(0, 10000) });
        } catch {
          results.push({ name, text: `[Binary file: ${name}]` });
        }
      }
    }

    return { files: results };
  }

  /**
   * Transcribe a video/audio file using Gemini File API.
   * Uploads file to Gemini, then asks it to transcribe.
   */
  async transcribeVideo(filePath: string): Promise<string> {
    const logger = new Logger('AiService.transcribeVideo');

    if (!existsSync(filePath)) {
      logger.warn(`File not found: ${filePath}`);
      return '';
    }

    const fileStat = await stat(filePath);
    if (fileStat.size > 100 * 1024 * 1024) {
      logger.warn(`File too large for Gemini (${(fileStat.size / 1024 / 1024).toFixed(1)}MB): ${filePath}`);
      return '';
    }

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      const fileBuffer = readFileSync(filePath);
      const fileName = filePath.split(/[\\/]/).pop() || 'video.mp4';
      const ext = fileName.split('.').pop()?.toLowerCase() || 'mp4';

      // Determine MIME type
      const mimeMap: Record<string, string> = {
        mp4: 'video/mp4', webm: 'video/webm', avi: 'video/x-msvideo',
        mov: 'video/quicktime', mkv: 'video/x-matroska',
        mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
        m4a: 'audio/mp4', flac: 'audio/flac',
      };
      const mimeType = mimeMap[ext] || 'video/mp4';

      // Step 1: Upload file to Gemini File API
      const uploadUrl = `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`;
      const uploadResp = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'X-Goog-Upload-Command': 'upload, finalize',
          'X-Goog-Upload-Header-Content-Length': String(fileBuffer.length),
          'X-Goog-Upload-Header-Content-Type': mimeType,
          'Content-Type': mimeType,
        },
        body: fileBuffer,
      });

      if (!uploadResp.ok) {
        const errText = await uploadResp.text().catch(() => '');
        logger.warn(`Gemini file upload failed (${uploadResp.status}): ${errText.slice(0, 200)}`);
        return '';
      }

      const uploadData: any = await uploadResp.json();
      const fileUri = uploadData?.file?.uri;
      if (!fileUri) {
        logger.warn('No file URI returned from Gemini upload');
        return '';
      }

      // Step 2: Wait for file processing (poll state)
      const fileApiName = uploadData?.file?.name;
      let fileState = uploadData?.file?.state || 'PROCESSING';
      let attempts = 0;
      while (fileState === 'PROCESSING' && attempts < 30) {
        await new Promise(r => setTimeout(r, 2000));
        const checkResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/${fileApiName}?key=${apiKey}`,
        );
        if (checkResp.ok) {
          const checkData: any = await checkResp.json();
          fileState = checkData?.state || 'ACTIVE';
        }
        attempts++;
      }

      if (fileState !== 'ACTIVE') {
        logger.warn(`Gemini file not ready after polling: state=${fileState}`);
      }

      // Step 3: Ask Gemini to transcribe
      const model = 'gemini-2.5-pro';
      const transcribeUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const transcribeResp = await fetch(transcribeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { fileData: { mimeType, fileUri } },
              { text: 'Transcribe this audio/video completely. Output ONLY the transcript text, word for word. Include timestamps if possible in format [MM:SS]. Do not add commentary.' },
            ],
          }],
          generationConfig: { temperature: 0.1 },
        }),
      });

      if (!transcribeResp.ok) {
        const errText = await transcribeResp.text().catch(() => '');
        logger.warn(`Gemini transcription failed (${transcribeResp.status}): ${errText.slice(0, 200)}`);
        return '';
      }

      const transcribeData: any = await transcribeResp.json();
      const parts = transcribeData?.candidates?.[0]?.content?.parts;
      const transcript = Array.isArray(parts) 
        ? parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join('')
        : '';

      logger.log(`Gemini transcription complete (${transcript.length} chars) for ${fileName}`);
      return transcript.trim();
    } catch (err: any) {
      logger.warn(`Gemini transcription error: ${err?.message}`);
      return '';
    }
  }

  // ─── Chat History Persistence ───

  private normalizeChatSender(value: unknown): "user" | "ai" {
    const sender = String(value || '').trim().toLowerCase();
    return sender === 'user' ? 'user' : 'ai';
  }

  private normalizeChatContent(value: unknown): string {
    return String(value || '').trim();
  }

  private areEquivalentMessages(
    left: Array<{ sender: string; content: string }>,
    right: Array<{ sender: string; content: string }>,
  ): boolean {
    if (left.length !== right.length) return false;

    for (let i = 0; i < left.length; i += 1) {
      if (
        this.normalizeChatSender(left[i]?.sender) !== this.normalizeChatSender(right[i]?.sender)
        || this.normalizeChatContent(left[i]?.content) !== this.normalizeChatContent(right[i]?.content)
      ) {
        return false;
      }
    }

    return true;
  }

  private async findRecentDuplicateSession(
    client: PoolClient,
    params: {
      userId: string;
      title: string;
      subjectId: number | null;
      messages: Array<{ sender: string; content: string }>;
    },
  ) {
    const { rows } = await client.query(
      `SELECT id, user_id, title, subject_id, subject_name, created_at, updated_at
       FROM ai_chat_sessions
       WHERE user_id = $1
         AND title = $2
         AND COALESCE(subject_id, 0) = COALESCE($3::int, 0)
         AND created_at >= NOW() - INTERVAL '15 seconds'
       ORDER BY created_at DESC
       LIMIT 1`,
      [params.userId, params.title, params.subjectId],
    );

    const recent = rows[0];
    if (!recent) return null;

    if (params.messages.length === 0) {
      return recent;
    }

    const existingMessagesResult = await client.query(
      `SELECT sender, content
       FROM ai_chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC, id ASC`,
      [recent.id],
    );

    const existingMessages = existingMessagesResult.rows
      .map((row: any) => ({
        sender: this.normalizeChatSender(row?.sender),
        content: this.normalizeChatContent(row?.content),
      }))
      .filter((row: any) => row.content.length > 0);

    return this.areEquivalentMessages(existingMessages, params.messages) ? recent : null;
  }

  async listChatSessions(userId: string) {
    if (!this.pool) return [];
    const safeUserId = String(userId || '').trim();
    if (!safeUserId) return [];

    try {
      const { rows } = await this.pool.query(
        `SELECT id, user_id, title, subject_id, subject_name, created_at, updated_at
         FROM ai_chat_sessions
         WHERE user_id = $1
         ORDER BY updated_at DESC`,
        [safeUserId],
      );
      return rows;
    } catch (error: any) {
      this.logger.warn(`listChatSessions error: ${error?.message}`);
      return [];
    }
  }

  async getChatMessages(sessionId: number) {
    if (!this.pool || !Number.isInteger(sessionId) || sessionId <= 0) return [];

    try {
      const { rows } = await this.pool.query(
        `SELECT id, sender, content, created_at
         FROM ai_chat_messages
         WHERE session_id = $1
         ORDER BY created_at ASC, id ASC`,
        [sessionId],
      );
      return rows;
    } catch (error: any) {
      this.logger.warn(`getChatMessages error: ${error?.message}`);
      return [];
    }
  }

  async createChatSession(data: {
    userId: string;
    title: string;
    subjectId?: number;
    subjectName?: string;
    messages: { sender: string; content: string }[];
  }) {
    const safeUserId = String(data?.userId || '').trim();
    const safeTitle = String(data?.title || 'New chat').trim().slice(0, 160) || 'New chat';
    const safeSubjectName = String(data?.subjectName || '').trim();
    const numericSubjectId = Number(data?.subjectId);
    const safeSubjectId = Number.isInteger(numericSubjectId) && numericSubjectId > 0 ? numericSubjectId : null;

    const rawMessages = Array.isArray(data?.messages) ? data.messages : [];
    const sanitizedMessages: Array<{ sender: string; content: string }> = [];
    for (const message of rawMessages.slice(-200)) {
      const sender = this.normalizeChatSender(message?.sender);
      const content = this.normalizeChatContent(message?.content);
      if (!content) continue;

      const previous = sanitizedMessages[sanitizedMessages.length - 1];
      if (previous && previous.sender === sender && previous.content === content) {
        continue;
      }

      sanitizedMessages.push({ sender, content });
    }

    if (!this.pool) {
      return { 
        id: Date.now(), 
        user_id: safeUserId, 
        title: safeTitle, 
        subject_id: safeSubjectId, 
        subject_name: safeSubjectName || null,
        created_at: new Date(), 
        updated_at: new Date() 
      };
    }

    if (!safeUserId) {
      throw new Error('userId is required for chat session creation');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtext($1))`,
        [`ai_chat_session:${safeUserId}`],
      );

      const duplicateSession = await this.findRecentDuplicateSession(client, {
        userId: safeUserId,
        title: safeTitle,
        subjectId: safeSubjectId,
        messages: sanitizedMessages,
      });

      if (duplicateSession) {
        await client.query('COMMIT');
        return duplicateSession;
      }

      const { rows } = await client.query(
        `INSERT INTO ai_chat_sessions (user_id, title, subject_id, subject_name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, user_id, title, subject_id, subject_name, created_at, updated_at`,
        [safeUserId, safeTitle, safeSubjectId, safeSubjectName || null],
      );
      const session = rows[0];

      if (sanitizedMessages.length > 0) {
        const values: any[] = [];
        const placeholders: string[] = [];
        sanitizedMessages.forEach((m, i) => {
          const offset = i * 3;
          placeholders.push(`($${offset + 1}, $${offset + 2}, $${offset + 3})`);
          values.push(session.id, m.sender, m.content);
        });

        await client.query(
          `INSERT INTO ai_chat_messages (session_id, sender, content) VALUES ${placeholders.join(', ')}`,
          values,
        );
      }

      await client.query('COMMIT');
      return session;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failures.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteChatSession(sessionId: number) {
    if (!this.pool) return { ok: true };

    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      return { ok: false, error: 'Invalid session id' };
    }

    try {
      const result = await this.pool.query(`DELETE FROM ai_chat_sessions WHERE id = $1 RETURNING id`, [sessionId]);
      if ((result.rowCount || 0) === 0) {
        return { ok: false, error: 'Session not found' };
      }
      return { ok: true };
    } catch (error: any) {
      this.logger.warn(`deleteChatSession error: ${error?.message}`);
      return { ok: false, error: 'Unable to delete chat session' };
    }
  }

  // ─── FAST TUTOR SEARCH (for AI Tutor search-first page) ───

  /**
   * Fast search for doubts with minimal fields for AI Tutor
   * Returns: id, title, description (snippet), subject, topic, status, response_count, created_at, search_score
   * Uses SQL text search for relevance ranking
   */
  async searchDoubtsForTutor(query: string, subjectId?: number, limit = 10): Promise<any[]> {
    if (!this.pool) return [];
    const q = String(query || '').trim();
    if (!q || q.length < 2) return [];

    try {
      // Build search query with keyword matching on indexed columns
      const searchTerms = q.split(/\s+/).filter(t => t.length > 1);
      let sql = `
        SELECT 
          d.uuid::text AS id,
          d.title,
          d.description,
          s.name AS subject,
          d.topic,
          d.status,
          d.response_count,
          d.created_at,
          d.is_faq,
          (
            CASE 
              WHEN d.title ILIKE $1 THEN 100
              WHEN d.title ILIKE '%' || $2 || '%' THEN 50
              WHEN d.description ILIKE '%' || $2 || '%' THEN 25
              WHEN d.topic ILIKE '%' || $2 || '%' THEN 20
              ELSE 5
            END
          ) AS relevance_score
        FROM doubts d
        JOIN subjects s ON s.id = d.subject_id
        WHERE 1=1
      `;
      
      const params: any[] = [q, q];
      let paramIdx = 2;

      // Add keyword filters
      for (const term of searchTerms.slice(0, 3)) {
        paramIdx++;
        sql += ` AND (d.title ILIKE $${paramIdx} OR d.description ILIKE $${paramIdx} OR d.topic ILIKE $${paramIdx})`;
        params.push(`%${term}%`);
      }

      // Add subject filter if provided
      if (subjectId) {
        paramIdx++;
        sql += ` AND d.subject_id = $${paramIdx}`;
        params.push(subjectId);
      }

      sql += ` ORDER BY relevance_score DESC, d.response_count DESC, d.created_at DESC
               LIMIT ${Math.min(limit, 20)}`;

      const result = await this.pool.query(sql, params);
      
      return result.rows.map((row: any) => ({
        id: row.id,
        title: row.title,
        description: (row.description || '').slice(0, 300),
        subject: row.subject,
        topic: row.topic || 'General',
        status: row.status,
        responseCount: row.response_count,
        isFaq: row.is_faq,
        createdAt: row.created_at,
        relevanceScore: row.relevance_score,
      }));
    } catch (e: any) {
      this.logger.warn(`searchDoubtsForTutor error: ${e?.message}`);
      return [];
    }
  }

  /**
   * Generate AI answer based on retrieved doubts
   * Uses doubts as context instead of loading full knowledge base
   * Optimized for speed and relevance
   */
  async generateTutorAnswer(query: string, doubtsContext: any[], subjectName?: string): Promise<string> {
    if (!doubtsContext.length) {
      // If no doubts found, give a helpful response
      return `I didn't find similar doubts to your question: "${query}". 

Here's a tip: Try breaking down your question into smaller parts or rephrase it. You can also post a new doubt on the platform and the faculty will help!`;
    }

    // Build context from top matching doubts
    const contextLines = doubtsContext.slice(0, 5).map((d: any, i: number) => {
      const line = `**${i + 1}. ${d.title}**`;
      const snippet = d.description ? `\n   ${d.description.slice(0, 200)}...` : '';
      const meta = `\n   _${d.subject}${d.topic ? ' • ' + d.topic : ''} • ${d.responseCount} responses_`;
      return line + snippet + meta;
    }).join('\n\n');

    const systemPrompt = `You are a helpful AI Tutor for BITS Pilani WILP Nexus.
Focus on answering student questions clearly and concisely using the context of similar doubts below.
- Be encouraging and patient
- Reference similar doubts when relevant
- Use step-by-step explanations for complex topics
- Keep responses concise (under 200 words by default)
- Use markdown formatting and LaTeX for math ($..$ inline, $$...$$ block)
${subjectName ? `\n📚 Subject: ${subjectName}` : ''}`;

    const userPrompt = `Student question: "${query}"

Here are the most similar questions from other students:

${contextLines}

Based on these similar doubts and your expertise, how would you answer this question? Reference the similar doubts if they help explain the concept.`;

    try {
      const answer = await this.callAI({
        systemPrompt,
        userPrompt,
        temperature: 0.7,
        preference: "fast",
      });
      return answer.trim();
    } catch (e: any) {
      this.logger.warn(`generateTutorAnswer error: ${e?.message}`);
      // Fallback: summarize the matching doubts if AI fails
      return `Based on similar doubts from students:\n\n${contextLines}\n\nThe faculty will provide detailed answers on the platform. Feel free to ask follow-up questions!`;
    }
  }
}
