import { Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';

/**
 * Duplicate Doubt Detection Service
 * Uses TF-IDF + Cosine Similarity to find similar existing doubts
 * Prevents users from posting the same question twice
 * 
 * Algorithm:
 * 1. Tokenize new doubt title + description
 * 2. Calculate TF-IDF vectors for recent doubts
 * 3. Compute cosine similarity against new doubt
 * 4. Return doubts with similarity > threshold
 */
@Injectable()
export class DuplicateDoubtDetectionService {
  private readonly logger = new Logger('DuplicateDetection');
  private readonly SIMILARITY_THRESHOLD = 0.65; // 65% similar = potential duplicate
  private readonly MIN_QUERY_LENGTH = 20; // Ignore very short queries
  private readonly RECENT_DAYS = 30; // Only check last 30 days

  constructor(private pool?: Pool) {}

  /**
   * Find potential duplicate doubts
   * Returns list of existing doubts with similarity score
   */
  async findDuplicates(
    newDoubtTitle: string,
    newDoubtDescription: string,
    subjectId?: number,
    limit: number = 5,
  ): Promise<
    {
      uuid: string;
      title: string;
      description: string;
      author_email: string;
      created_at: Date;
      similarity: number;
      response_count: number;
    }[]
  > {
    try {
      // Validate input length
      const combinedText = `${newDoubtTitle} ${newDoubtDescription}`.trim();
      if (combinedText.length < this.MIN_QUERY_LENGTH) {
        return []; // Too short, skip check
      }

      // Get recent doubts from database
      const recentDoubts = await this._getRecentDoubts(subjectId);
      if (recentDoubts.length === 0) {
        return [];
      }

      // Tokenize new doubt
      const newTokens = this._tokenize(combinedText);
      const newTfidf = this._calculateTfidf(newTokens, [combinedText, ...recentDoubts.map((d) => `${d.title} ${d.description}`)]);

      // Calculate similarity for each recent doubt
      const similarities = recentDoubts.map((doubt) => ({
        doubt,
        similarity: this._cosineSimilarity(
          newTfidf,
          this._calculateTfidf(this._tokenize(`${doubt.title} ${doubt.description}`), [
            combinedText,
            ...recentDoubts.map((d) => `${d.title} ${d.description}`),
          ]),
        ),
      }));

      // Filter by threshold and sort
      return similarities
        .filter((s) => s.similarity >= this.SIMILARITY_THRESHOLD)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit)
        .map((s) => ({
          ...s.doubt,
          similarity: Math.round(s.similarity * 100), // Convert to percentage
        }));
    } catch (error) {
      this.logger.error(`Duplicate detection failed: ${error}`);
      return []; // Fail silently - don't block user from posting
    }
  }

  /**
   * Get recent doubts for comparison
   * Limited to last 30 days and same subject (if provided)
   */
  private async _getRecentDoubts(
    subjectId?: number,
  ): Promise<
    {
      uuid: string;
      title: string;
      description: string;
      author_email: string;
      created_at: Date;
      response_count: number;
    }[]
  > {
    if (!this.pool) return [];

    try {
      let sql = `
        SELECT uuid, title, description, author_email, created_at, response_count
        FROM doubts
        WHERE created_at > NOW() - INTERVAL '${this.RECENT_DAYS} days'
      `;

      const params: any[] = [];

      if (subjectId) {
        sql += ` AND subject_id = $1`;
        params.push(subjectId);
      }

      sql += ` ORDER BY created_at DESC LIMIT 100`; // Check recent 100

      const result = await this.pool.query(sql, params);
      return result.rows;
    } catch (error) {
      this.logger.warn(`Failed to fetch recent doubts: ${error}`);
      return [];
    }
  }

  /**
   * Simple tokenization: lowercase, split, remove stop words
   */
  private _tokenize(text: string): string[] {
    const stopWords = new Set([
      'the',
      'a',
      'an',
      'and',
      'or',
      'but',
      'in',
      'on',
      'at',
      'to',
      'for',
      'of',
      'with',
      'is',
      'are',
      'was',
      'were',
      'be',
      'been',
      'being',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'will',
      'would',
      'could',
      'should',
      'may',
      'might',
      'can',
      'this',
      'that',
      'these',
      'those',
      'i',
      'you',
      'he',
      'she',
      'it',
      'we',
      'they',
      'what',
      'which',
      'who',
      'when',
      'where',
      'why',
      'how',
    ]);

    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '') // Remove special chars
      .split(/\s+/)
      .filter((token) => token.length > 2 && !stopWords.has(token));
  }

  /**
   * Calculate TF-IDF vectors for a document
   */
  private _calculateTfidf(tokens: string[], allDocuments: string[]): Map<string, number> {
    const tfidf = new Map<string, number>();

    // Term Frequency (TF) - how often term appears in this document
    const termFreq = new Map<string, number>();
    for (const token of tokens) {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    }

    // Inverse Document Frequency (IDF) - how rare the term is across all documents
    const allTokens = new Set<string>();
    for (const doc of allDocuments) {
      const docTokens = this._tokenize(doc);
      docTokens.forEach((t) => allTokens.add(t));
    }

    for (const [token, freq] of termFreq.entries()) {
      // Count in how many documents this token appears
      const docsWithToken = allDocuments.filter((doc) =>
        this._tokenize(doc).includes(token),
      ).length;

      // Calculate TF-IDF
      const tf = freq / tokens.length;
      const idf = Math.log(allDocuments.length / (1 + docsWithToken)); // Add-one smoothing
      tfidf.set(token, tf * idf);
    }

    return tfidf;
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private _cosineSimilarity(vec1: Map<string, number>, vec2: Map<string, number>): number {
    let dotProduct = 0;
    let magnitude1 = 0;
    let magnitude2 = 0;

    // Dot product
    for (const [key, val1] of vec1.entries()) {
      const val2 = vec2.get(key) || 0;
      dotProduct += val1 * val2;
      magnitude1 += val1 * val1;
    }

    // Add missing terms from vec2
    for (const [key, val2] of vec2.entries()) {
      if (!vec1.has(key)) {
        magnitude2 += val2 * val2;
      }
    }

    // Magnitude calculation (continued)
    for (const val of vec1.values()) {
      magnitude1 += val * val;
    }

    magnitude1 = Math.sqrt(magnitude1);
    magnitude2 = Math.sqrt(magnitude2 + magnitude1);

    // Cosine similarity
    if (magnitude1 === 0 || magnitude2 === 0) {
      return 0;
    }

    return dotProduct / (magnitude1 * magnitude2);
  }
}

/**
 * Simple string similarity fallback
 * Used if TF-IDF is too expensive
 * Uses Levenshtein distance normalized to 0-1 scale
 */
export class SimpleStringSimilarity {
  /**
   * Calculate Levenshtein distance
   */
  static levenshteinDistance(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;
    const matrix: number[][] = Array(len1 + 1)
      .fill(null)
      .map(() => Array(len2 + 1).fill(0));

    for (let i = 0; i <= len1; i++) matrix[i][0] = i;
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1, // deletion
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j - 1] + cost, // substitution
        );
      }
    }

    return matrix[len1][len2];
  }

  /**
   * Normalized similarity (0-1)
   */
  static similarity(str1: string, str2: string): number {
    const maxLen = Math.max(str1.length, str2.length);
    if (maxLen === 0) return 1; // Both empty
    const distance = this.levenshteinDistance(str1.toLowerCase(), str2.toLowerCase());
    return 1 - distance / maxLen;
  }
}
