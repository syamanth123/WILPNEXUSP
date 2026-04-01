/**
 * AI Context Cache Module
 * Optimized caching for tutor context to reduce database queries and API token usage
 * 
 * Features:
 * - In-memory cache with TTL (Time To Live)
 * - Automatic cache invalidation
 * - Pagination support
 * - Reduced context size for faster responses
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // milliseconds
}

export class ContextCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private readonly DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes
  private readonly CLEANUP_INTERVAL = 1 * 60 * 1000; // Clean every 1 minute

  constructor() {
    // Auto-cleanup expired entries periodically
    setInterval(() => this.cleanup(), this.CLEANUP_INTERVAL);
  }

  /**
   * Get cached value if not expired
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const isExpired = Date.now() - entry.timestamp > entry.ttl;
    if (isExpired) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set cache value with optional TTL
   */
  set<T>(key: string, value: T, ttl: number = this.DEFAULT_TTL): void {
    this.cache.set(key, {
      data: value,
      timestamp: Date.now(),
      ttl,
    });
  }

  /**
   * Delete specific cache key
   */
  delete(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Invalidate all cache keys matching a pattern
   */
  invalidatePattern(pattern: string | RegExp): void {
    const regex = typeof pattern === 'string'
      ? new RegExp(pattern)
      : pattern;

    for (const [key] of this.cache.entries()) {
      if (regex.test(key)) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Remove expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    return {
      size: this.cache.size,
      entries: Array.from(this.cache.keys()),
    };
  }
}

/**
 * Singleton instance
 */
export const contextCache = new ContextCache();

/**
 * Cache key builders
 */
export const CacheKeys = {
  doubtsContext: (subjectId?: number, page: number = 1) =>
    `doubts_context:${subjectId || 'all'}:p${page}`,
  knowledgeBase: (workspace?: string, page: number = 1) =>
    `kb:${workspace || 'all'}:p${page}`,
  platformStats: () => 'platform:stats',
  quizAnalytics: (workspace?: string) =>
    `quiz:analytics:${workspace || 'all'}`,
  faqContext: (subjectId?: number) =>
    `faq:${subjectId || 'all'}`,
  resolvedContext: (subjectId?: number) =>
    `resolved:${subjectId || 'all'}`,
  discussionsContext: (workspace?: string) =>
    `discussions:${workspace || 'all'}`,
};
