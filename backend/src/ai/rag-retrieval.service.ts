
import { Injectable, Inject, Logger, Optional } from "@nestjs/common";
import { Pool } from "pg";

export interface RetrievedChunk {
  id: string;
  kbId: string;
  content: string;
  chunkIndex: number;
  metadata: any;
  title: string;
  fileName: string;
  relevanceScore?: number;
  relevanceStatus?: string;
  embeddingScore?: number;
  keywordScore?: number;
  combinedScore?: number;
  termMatchCount?: number;
}

@Injectable()
export class RagRetrievalService {
  private readonly logger = new Logger(RagRetrievalService.name);

  constructor(@Optional() @Inject("PG_POOL") private pool?: Pool) {}

  private tokenizeQuery(query: string): string[] {
    const stopWords = new Set([
      "the", "is", "are", "was", "were", "a", "an", "and", "or", "to", "for", "of", "in", "on", "at",
      "can", "could", "would", "should", "how", "what", "why", "when", "where", "who", "which", "explain",
      "please", "about", "with", "from", "into", "that", "this", "it", "be", "as",
    ]);

    return String(query || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .map((word) => word.trim())
      .filter((word) => word.length >= 3 && !stopWords.has(word));
  }

  private normalizeChunkText(text: string, maxChars = 1400): string {
    const normalized = String(text || "")
      .replace(/\r/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();

    if (normalized.length <= maxChars) return normalized;
    return `${normalized.slice(0, maxChars).trim()}...`;
  }

  private isLowQualityContent(content: string): boolean {
    const text = String(content || "").trim();
    if (!text) return true;
    if (text.length < 80) return true;

    const alphaNumMatches = text.match(/[a-z0-9]/gi) || [];
    const alphaNumRatio = alphaNumMatches.length / Math.max(text.length, 1);
    if (alphaNumRatio < 0.45) return true;

    const words = text
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/[^a-z0-9]/g, ""))
      .filter((word) => word.length >= 2);

    if (words.length < 12) return true;
    const uniqueWords = new Set(words);
    if (uniqueWords.size < 8) return true;

    return false;
  }

  private diversifyBySource(chunks: RetrievedChunk[], topK: number): RetrievedChunk[] {
    const perSourceLimit = 2;
    const sourceCounts = new Map<string, number>();
    const selected: RetrievedChunk[] = [];

    for (const chunk of chunks) {
      const source = String(chunk.fileName || chunk.title || "Unknown source").trim().toLowerCase();
      const used = sourceCounts.get(source) || 0;
      if (used >= perSourceLimit) continue;

      sourceCounts.set(source, used + 1);
      selected.push(chunk);
      if (selected.length >= topK) break;
    }

    if (selected.length >= topK) return selected;

    for (const chunk of chunks) {
      if (selected.includes(chunk)) continue;
      selected.push(chunk);
      if (selected.length >= topK) break;
    }

    return selected;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const apiKey = process.env.GEMINI_API_KEY || "";
      if (!apiKey) return [];
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text }] }
        })
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data?.embedding?.values || [];
    } catch { return []; }
  }

  async retrieveChunks(params: {
    query: string;
    subjectId?: number;
    workspace?: string;
    chapterId?: string;
    subtopicId?: string;
    selectedFileIds?: string[];
    topK?: number;
    minCombinedScore?: number;
    minKeywordScore?: number;
    includeLowQuality?: boolean;
  }): Promise<RetrievedChunk[]> {
    if (!this.pool) return [];

    try {
      const { query, subjectId, workspace, selectedFileIds, chapterId, subtopicId } = params;
      const terms = this.tokenizeQuery(query);
      const topK = Math.max(1, Math.min(Number(params.topK || 8), 20));
      const candidateLimit = Math.max(topK * 30, 120);
      const queryEmbedding = await this.generateEmbedding(query);
      const hasQueryEmbedding = Array.isArray(queryEmbedding) && queryEmbedding.length > 0;
      const includeLowQuality = Boolean(params.includeLowQuality);
      const minCombinedScore = Number.isFinite(Number(params.minCombinedScore))
        ? Number(params.minCombinedScore)
        : undefined;
      const minKeywordScore = Number.isFinite(Number(params.minKeywordScore))
        ? Number(params.minKeywordScore)
        : undefined;

      const values: any[] = [];
      const hasScopeHint = Boolean(
        subjectId
        || String(workspace || "").trim().length > 0
        || (Array.isArray(selectedFileIds) && selectedFileIds.length > 0)
        || String(chapterId || "").trim().length > 0
        || String(subtopicId || "").trim().length > 0,
      );

      // Avoid returning arbitrary latest chunks for very broad/general prompts.
      if (terms.length === 0 && !hasScopeHint) {
        return [];
      }

      let baseSql = `
        SELECT
          c.id,
          c.kb_id as "kbId",
          c.content,
          c.chunk_index as "chunkIndex",
          c.metadata,
          c.embedding,
          kb.title,
          kb.file_name as "fileName"
      `;

      let paramCounter = 1;

      if (terms.length > 0) {
        const termHitsExpr = terms
          .map(() => `CASE WHEN c.content ILIKE $${paramCounter++} THEN 1 ELSE 0 END`)
          .join(" + ");
        baseSql += `, (${termHitsExpr})::int as "termHits"`;
        values.push(...terms.map((term) => `%${term}%`));
      } else {
        baseSql += `, 0::int as "termHits"`;
      }

      baseSql += `
        FROM knowledge_base_chunks c
        JOIN knowledge_base kb ON c.kb_id = kb.id
        WHERE (
          LOWER(COALESCE(kb.processing_status, '')) IN ('indexed', 'processed')
          OR (
            COALESCE(kb.processing_status, '') = ''
            AND kb.parse_status IN ('completed', 'cached')
          )
        )
      `;

      const explicitWorkspace = String(workspace || "").trim();
      if (explicitWorkspace.length > 0) {
        baseSql += ` AND LOWER(kb.workspace) = LOWER($${paramCounter++})`;
        values.push(explicitWorkspace);
      }

      // Filter by Workspace / Subject
      if (subjectId) {
        try {
          const subjectRes = await this.pool.query(
            `SELECT name FROM subjects WHERE id = $1`,
            [subjectId],
          );
          if (subjectRes.rows.length > 0) {
            const subjectName = String(subjectRes.rows[0].name || "").trim();
            if (subjectName) {
              baseSql += ` AND LOWER(kb.workspace) = LOWER($${paramCounter++})`;
              values.push(subjectName);
            }
          }
        } catch (subjectErr: any) {
          this.logger.warn(`Subject-to-workspace lookup failed: ${subjectErr?.message || subjectErr}`);
        }
      }

      // Filter by specific files
      if (selectedFileIds && selectedFileIds.length > 0) {
        const fileNamesPlaceholders = selectedFileIds.map(() => `$${paramCounter++}`).join(", ");
        baseSql += ` AND kb.id::text IN (${fileNamesPlaceholders})`;
        values.push(...selectedFileIds);
      }

      const chapterHint = String(chapterId || "").trim();
      if (chapterHint.length > 0) {
        baseSql += ` AND (c.content ILIKE $${paramCounter++} OR c.metadata::text ILIKE $${paramCounter++})`;
        values.push(`%${chapterHint}%`);
        values.push(`%${chapterHint}%`);
      }

      const subtopicHint = String(subtopicId || "").trim();
      if (subtopicHint.length > 0) {
        baseSql += ` AND (c.content ILIKE $${paramCounter++} OR c.metadata::text ILIKE $${paramCounter++})`;
        values.push(`%${subtopicHint}%`);
        values.push(`%${subtopicHint}%`);
      }

      // Keep lexical guardrails enabled even when embeddings are available.
      if (terms.length > 0) {
        const termContent = terms.map(() => `c.content ILIKE $${paramCounter++}`);
        const termMeta = terms.map(() => `c.metadata::text ILIKE $${paramCounter++}`);
        baseSql += ` AND ((${termContent.join(" OR ")}) OR (${termMeta.join(" OR ")}))`;
        values.push(...terms.map((term) => `%${term}%`));
        values.push(...terms.map((term) => `%${term}%`));
      }

      baseSql += `
        ORDER BY "termHits" DESC, kb.created_at DESC, c.chunk_index ASC
        LIMIT $${paramCounter++}
      `;
      values.push(candidateLimit);

      const result = await this.pool.query(baseSql, values);

      const scored = result.rows.map((row) => {
        const chunkEmbedding = this.normalizeEmbedding(row.embedding);
        const embeddingScore = hasQueryEmbedding && chunkEmbedding.length > 0
          ? this.cosineSimilarity(queryEmbedding, chunkEmbedding)
          : 0;
        const keywordScore = this.computeKeywordScore(String(row.content || ""), terms);
        const termHits = Number(row.termHits || 0);
        const termHitScore = terms.length > 0
          ? Math.min(termHits / terms.length, 1)
          : 0;
        const combinedScore = hasQueryEmbedding
          ? (embeddingScore * 0.7) + (keywordScore * 0.22) + (termHitScore * 0.08)
          : (keywordScore * 0.82) + (termHitScore * 0.18);
        const relevanceScore = Math.round(combinedScore * 100);

        let relevanceStatus = "low";
        if (combinedScore >= 0.66 || embeddingScore >= 0.74 || keywordScore >= 0.72) {
          relevanceStatus = "high";
        } else if (combinedScore >= 0.38 || keywordScore >= 0.22) {
          relevanceStatus = "partial";
        }

        const content = this.normalizeChunkText(String(row.content || ""));
        const normalizedMetadata = {
          ...(row.metadata || {}),
          sourceFileName: String(row.fileName || row.title || "Unknown source"),
          sourceTitle: String(row.title || row.fileName || "Untitled"),
        };

        return {
          id: String(row.id),
          kbId: String(row.kbId),
          content,
          chunkIndex: Number(row.chunkIndex || 0),
          metadata: normalizedMetadata,
          title: String(row.title || "Untitled"),
          fileName: String(row.fileName || row.title || "Unknown source"),
          relevanceScore,
          relevanceStatus,
          embeddingScore,
          keywordScore,
          combinedScore,
          termMatchCount: termHits,
        } as RetrievedChunk;
      });

      let filtered = scored;

      const combinedThreshold = minCombinedScore ?? (hasScopeHint ? 0.25 : 0.33);
      const keywordThreshold = minKeywordScore ?? (terms.length > 0 ? 0.12 : 0);

      filtered = scored.filter((chunk) => {
        const combined = Number(chunk.combinedScore || 0);
        const keyword = Number(chunk.keywordScore || 0);
        const passesScore = combined >= combinedThreshold || keyword >= keywordThreshold;
        const passesQuality = includeLowQuality ? true : !this.isLowQualityContent(chunk.content);
        const status = String(chunk.relevanceStatus || "").toLowerCase();
        const passesStatus = includeLowQuality ? true : status === "high" || status === "partial";
        return passesScore && passesQuality && passesStatus;
      });

      if (filtered.length === 0 && hasScopeHint) {
        filtered = scored.filter((chunk) => includeLowQuality || !this.isLowQualityContent(chunk.content));
      }

      if (filtered.length === 0) {
        return [];
      }

      filtered.sort((a, b) => {
        const scoreDiff = Number(b.combinedScore || 0) - Number(a.combinedScore || 0);
        if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
        const keywordDiff = Number(b.keywordScore || 0) - Number(a.keywordScore || 0);
        if (Math.abs(keywordDiff) > 1e-6) return keywordDiff;
        const termDiff = Number(b.termMatchCount || 0) - Number(a.termMatchCount || 0);
        if (termDiff !== 0) return termDiff;
        return Number(a.chunkIndex || 0) - Number(b.chunkIndex || 0);
      });

      return this.diversifyBySource(filtered, topK);
    } catch (error) {
      console.error("[RagRetrievalService] Retrieval failed:", error);
      return [];
    }
  }

  private normalizeEmbedding(value: any): number[] {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value.map((n) => Number(n)).filter((n) => Number.isFinite(n));
    }

    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          return parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n));
        }
      } catch {
        return [];
      }
    }

    return [];
  }

  private computeKeywordScore(content: string, terms: string[]): number {
    if (!content || terms.length === 0) return 0;

    const normalized = content.toLowerCase();
    let matchedTerms = 0;
    let totalHits = 0;

    for (const term of terms) {
      if (!term) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "g");
      const hits = normalized.match(regex)?.length || 0;
      if (hits > 0) matchedTerms += 1;
      totalHits += hits;
    }

    const coverage = matchedTerms / terms.length;
    const density = Math.min(totalHits / 10, 1);
    return Math.min((coverage * 0.75) + (density * 0.25), 1);
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    if (len === 0) return 0;

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < len; i += 1) {
      const av = Number(a[i] || 0);
      const bv = Number(b[i] || 0);
      dot += av * bv;
      normA += av * av;
      normB += bv * bv;
    }

    if (normA <= 0 || normB <= 0) return 0;

    const value = dot / (Math.sqrt(normA) * Math.sqrt(normB));
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
  }
}


