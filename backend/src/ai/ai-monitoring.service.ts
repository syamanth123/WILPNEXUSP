import { Injectable, Logger } from '@nestjs/common';

/**
 * Request metric interface for type safety
 */
interface RequestMetric {
  timestamp: number;
  duration: number;
  tokens: number;
  cached: boolean;
  success: boolean;
  error?: string;
}

/**
 * Production monitoring for AI service
 * Tracks latency, errors, and performance metrics
 */
@Injectable()
export class AiMonitoringService {
  private readonly logger = new Logger('AiMonitoring');
  private metrics: Map<string, RequestMetric[]> = new Map();
  private readonly maxMetricsPerType = 1000; // Keep latest 1000 records

  /**
   * Record request metric
   */
  recordRequest(
    type: string, // 'chat', 'quiz', 'doubt', etc.
    duration: number,
    tokens: number,
    cached: boolean,
    success: boolean,
    error?: string,
  ): void {
    if (!this.metrics.has(type)) {
      this.metrics.set(type, []);
    }

    const list = this.metrics.get(type)!;
    list.push({
      timestamp: Date.now(),
      duration,
      tokens,
      cached,
      success,
      error,
    });

    // Trim old records
    if (list.length > this.maxMetricsPerType) {
      list.shift();
    }

    // Log slow requests
    if (duration > 5000) {
      this.logger.warn(`🐌 Slow request: ${type} took ${duration}ms via ${cached ? 'cache' : 'API'}`);
    }
  }

  /**
   * Get statistics for request type
   */
  getStats(type: string) {
    const metrics = this.metrics.get(type) || [];
    if (metrics.length === 0) {
      return null;
    }

    const successful = metrics.filter((m) => m.success);
    const cached = metrics.filter((m) => m.cached);
    const durations = metrics.map((m) => m.duration);
    const tokens = metrics.map((m) => m.tokens);

    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const percentile = (arr: number[], p: number) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length * (p / 100))];
    };

    return {
      type,
      totalRequests: metrics.length,
      successRate: ((successful.length / metrics.length) * 100).toFixed(1) + '%',
      cacheHitRate: ((cached.length / metrics.length) * 100).toFixed(1) + '%',
      latency: {
        avg: avg(durations).toFixed(0) + 'ms',
        p50: percentile(durations, 50).toFixed(0) + 'ms',
        p95: percentile(durations, 95).toFixed(0) + 'ms',
        p99: percentile(durations, 99).toFixed(0) + 'ms',
        min: Math.min(...durations) + 'ms',
        max: Math.max(...durations) + 'ms',
      },
      tokens: {
        avg: Math.round(avg(tokens)),
        total: tokens.reduce((a, b) => a + b, 0),
      },
      lastError: metrics
        .filter((m) => m.error)
        .slice(-1)[0]?.error || 'None',
    };
  }

  /**
   * Get all statistics
   */
  getAllStats() {
    const stats = {
      types: {} as Record<string, any>,
      summary: {
        totalRequests: 0,
        totalTokens: 0,
        avgLatency: 0,
      },
    };

    let totalDuration = 0;
    let totalTokens = 0;
    let totalRequests = 0;

    for (const [type, metrics] of this.metrics.entries()) {
      const typeStats = this.getStats(type);
      if (typeStats) {
        stats.types[type] = typeStats;
        totalDuration += metrics.reduce((sum, m) => sum + m.duration, 0);
        totalTokens += metrics.reduce((sum, m) => sum + m.tokens, 0);
        totalRequests += metrics.length;
      }
    }

    stats.summary = {
      totalRequests,
      totalTokens,
      avgLatency: totalRequests > 0 ? Math.round(totalDuration / totalRequests) : 0,
    };

    return stats;
  }

  /**
   * Clear old metrics (keep only last 24 hours)
   */
  cleanup(): void {
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    let removed = 0;

    for (const [type, metrics] of this.metrics.entries()) {
      const before = metrics.length;
      this.metrics.set(
        type,
        metrics.filter((m) => m.timestamp > oneDayAgo),
      );
      removed += before - metrics.length;
    }

    if (removed > 0) {
      this.logger.debug(`Cleanup: Removed ${removed} old metrics`);
    }
  }
}
