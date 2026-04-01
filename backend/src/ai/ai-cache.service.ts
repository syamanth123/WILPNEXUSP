import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * Cache entry interface for typed caching
 */
interface CacheEntry {
  data: any;
  expiry: number;
  hits: number;
  createdAt: number;
}

/**
 * Production-grade caching service with multi-tier strategy
 * - L1: In-memory cache (instant, < 1ms)
 * - L2: Persistent storage (Redis-ready, not required for MVP)
 */
@Injectable()
export class AiCacheService {
  private readonly logger = new Logger('AiCacheService');
  private cache = new Map<string, CacheEntry>();
  private hitCount = 0;
  private missCount = 0;
  private readonly maxCacheSize = 1000; // Prevent memory bloat
  private readonly defaultTTL = 60 * 60 * 1000; // 1 hour default

  /**
   * Generate cache key from prompt/context
   * Uses SHA-256 hash for collision-resistant keys
   */
  generateCacheKey(
    prompt: string,
    context?: string,
    model?: string,
    temperature?: number,
  ): string {
    const normalizedPrompt = prompt.trim().toLowerCase();
    const normalizedContext = (context || '').trim().toLowerCase();
    const key = `${normalizedPrompt}|${normalizedContext}|${model || 'default'}|${temperature || 0.3}`;
    return crypto.createHash('sha256').update(key).digest('hex');
  }

  /**
   * Get cached response if exists and not expired
   */
  get<T = any>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.missCount++;
      return null;
    }

    // Check expiry
    if (entry.expiry < Date.now()) {
      this.cache.delete(key);
      this.missCount++;
      return null;
    }

    // Cache hit
    entry.hits++;
    this.hitCount++;
    this.logger.debug(`Cache HIT (${this.hitCount}/${this.hitCount + this.missCount}): key=${key}`);
    return entry.data as T;
  }

  /**
   * Set cache entry with TTL
   */
  set(key: string, data: any, ttlMs: number = this.defaultTTL): void {
    // LRU eviction: remove least-used entries if cache is full
    if (this.cache.size >= this.maxCacheSize) {
      const lruKey = Array.from(this.cache.entries()).sort(
        (a, b) => (a[1].hits || 0) - (b[1].hits || 0),
      )[0]?.[0];
      if (lruKey) {
        this.cache.delete(lruKey);
        this.logger.debug(`Cache evicted LRU entry: ${lruKey}`);
      }
    }

    this.cache.set(key, {
      data,
      expiry: Date.now() + ttlMs,
      hits: 0,
      createdAt: Date.now(),
    });

    this.logger.debug(`Cache SET: key=${key}, ttl=${ttlMs}ms`);
  }

  /**
   * Delete specific cache entry
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear entire cache
   */
  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    this.hitCount = 0;
    this.missCount = 0;
    this.logger.log(`Cache cleared (${size} entries removed)`);
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const total = this.hitCount + this.missCount;
    return {
      size: this.cache.size,
      hitRate: total > 0 ? ((this.hitCount / total) * 100).toFixed(2) + '%' : 'N/A',
      hits: this.hitCount,
      misses: this.missCount,
      total,
    };
  }

  /**
   * Cleanup expired entries (run periodically)
   */
  cleanupExpired(): number {
    let removed = 0;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiry < Date.now()) {
        this.cache.delete(key);
        removed++;
      }
    }
    if (removed > 0) {
      this.logger.debug(`Cleanup: removed ${removed} expired entries`);
    }
    return removed;
  }

  /**
   * Cache doubt responses by question
   * Question hash is used as key, response is cached for 24 hours
   */
  cacheDoubtResponse(questionText: string, response: string): string {
    const key = this.generateCacheKey(questionText);
    this.set(key, response, 24 * 60 * 60 * 1000); // 24 hours
    return key;
  }

  /**
   * Try to get cached doubt response
   */
  getDoubtResponse(questionText: string): string | null {
    const key = this.generateCacheKey(questionText);
    return this.get<string>(key);
  }
}
