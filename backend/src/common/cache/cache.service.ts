import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';

/**
 * In-memory caching service with TTL support
 * 
 * Usage:
 * - Production: Suitable for single-server deployments (<100 concurrent users)
 * - Multi-server: Use Redis-backed version instead
 * 
 * Default TTLs:
 * - Subjects: 1 hour (3600s)
 * - Knowledge Base: 30 minutes (1800s)
 * - AI Responses: 15 minutes (900s)
 * - Dashboard: 5 minutes (300s)
 */

interface CacheEntry {
  data: any;
  expiry: number;
  createdAt: number;
  hitCount: number;
}

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private cache = new Map<string, CacheEntry>();
  private cleanupInterval: any;

  private readonly DEFAULT_TTL = 300; // 5 minutes
  private readonly CLEANUP_INTERVAL = 60000; // 1 minute

  onModuleInit() {
    // Start cleanup interval to remove expired entries
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, this.CLEANUP_INTERVAL);
  }

  onModuleDestroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval as any);
    }
    this.cache.clear();
  }

  /**
   * Set a value in cache with optional TTL
   * @param key Cache key
   * @param data Data to cache
   * @param ttlSeconds Time to live in seconds (default: 300)
   */
  set<T>(key: string, data: T, ttlSeconds: number = this.DEFAULT_TTL): void {
    this.cache.set(key, {
      data,
      expiry: Date.now() + ttlSeconds * 1000,
      createdAt: Date.now(),
      hitCount: 0,
    });
  }

  /**
   * Get a value from cache
   * Returns null if key doesn't exist or is expired
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // Check expiry
    if (entry.expiry < Date.now()) {
      this.cache.delete(key);
      return null;
    }

    // Increment hit count for monitoring
    entry.hitCount++;

    return entry.data as T;
  }

  /**
   * Get or set pattern - atomically retrieve or compute and cache
   */
  async getOrSet<T>(
    key: string,
    computeFn: () => Promise<T>,
    ttlSeconds?: number,
  ): Promise<T> {
    // Try to get from cache
    const cached = this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    // Compute and cache
    const data = await computeFn();
    this.set(key, data, ttlSeconds);

    return data;
  }

  /**
   * Invalidate a specific cache key
   */
  invalidate(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Invalidate all keys matching a pattern
   * Pattern supports wildcards: 'subject:*', 'ai:*:response'
   * 
   * Examples:
   * - 'subjects:*' matches 'subjects:all', 'subjects:123'
   * - 'ai:*:response' matches 'ai:xyz:response'
   * - 'doubt:*' matches 'doubt:uuid1', 'doubt:uuid2'
   */
  invalidatePattern(pattern: string): number {
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$',
    );

    let count = 0;
    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        count++;
      }
    }

    return count;
  }

  /**
   * Check if key exists and is not expired
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Get cache size in bytes (approximate)
   */
  getSize(): number {
    let bytes = 0;
    for (const entry of this.cache.values()) {
      bytes += JSON.stringify(entry.data).length;
    }
    return bytes;
  }

  /**
   * Clear entire cache
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Remove expired entries
   * Called automatically every minute
   */
  private cleanup(): void {
    const now = Date.now();
    let removed = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiry < now) {
        this.cache.delete(key);
        removed++;
      }
    }

    if (removed > 0) {
      // Optional: Log cleanup activity
      // console.log(`Cache cleanup: removed ${removed} expired entries`);
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    let totalHits = 0;
    let totalSize = 0;
    const now = Date.now();
    let expired = 0;

    for (const entry of this.cache.values()) {
      totalHits += entry.hitCount;
      totalSize += JSON.stringify(entry.data).length;
      if (entry.expiry < now) {
        expired++;
      }
    }

    return {
      entries: this.cache.size,
      sizeBytes: totalSize,
      totalHits,
      expiredCount: expired,
      avgHitsPerEntry: this.cache.size > 0 ? totalHits / this.cache.size : 0,
    };
  }

  /**
   * Get all cache keys (useful for debugging)
   */
  getKeys(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Get details of a specific cache entry (for monitoring)
   */
  getEntry(key: string) {
    const entry = this.cache.get(key);
    if (!entry) return null;

    return {
      key,
      sizeBytes: JSON.stringify(entry.data).length,
      expiresIn: Math.max(0, entry.expiry - Date.now()),
      hitCount: entry.hitCount,
      age: Date.now() - entry.createdAt,
      isExpired: entry.expiry < Date.now(),
    };
  }

  /**
   * Warm cache with initial data (called on startup)
   * Useful for frequently accessed data like subjects
   */
  async warmCache(
    config: Array<{ key: string; loader: () => Promise<any>; ttl: number }>,
  ): Promise<void> {
    for (const item of config) {
      try {
        const data = await item.loader();
        this.set(item.key, data, item.ttl);
      } catch (error) {
        console.error(`Failed to warm cache for key ${item.key}:`, error);
      }
    }
  }
}
