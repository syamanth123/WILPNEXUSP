import { Injectable, NestMiddleware, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { ConfigService } from '../config/config.service';

/**
 * Token bucket rate limiter implementation
 * Flexible, efficient, allows burst traffic
 */
@Injectable()
export class RateLimiterService {
  private buckets = new Map<string, { tokens: number; lastRefill: number }>();

  constructor(private readonly config: ConfigService) {
    // Clean up expired buckets every 5 minutes
    setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  /**
   * Check if request is allowed
   * Returns true if request can proceed
   */
  isAllowed(
    key: string,
    tokensRequired: number = 1,
    maxTokens: number,
    refillRate: number,
  ): boolean {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      // New bucket
      bucket = { tokens: maxTokens, lastRefill: now };
      this.buckets.set(key, bucket);
      bucket.tokens -= tokensRequired;
      return bucket.tokens >= 0;
    }

    // Refill tokens based on time elapsed
    const timePassed = now - bucket.lastRefill;
    const tokensToAdd = (timePassed / 1000) * refillRate; // refillRate is tokens per second
    bucket.tokens = Math.min(maxTokens, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    // Check if allowed
    if (bucket.tokens >= tokensRequired) {
      bucket.tokens -= tokensRequired;
      return true;
    }

    return false;
  }

  /**
   * Get remaining tokens for a key
   */
  getRemaining(key: string, refillRate: number): number {
    const bucket = this.buckets.get(key);
    if (!bucket) return 100; // Default bucket
    return Math.floor(bucket.tokens);
  }

  /**
   * Reset a key (for testing or manual override)
   */
  reset(key: string): void {
    this.buckets.delete(key);
  }

  /**
   * Manual cleanup - remove old buckets (older than 1 hour)
   */
  private cleanup(): void {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const keysToDelete: string[] = [];

    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.lastRefill < oneHourAgo) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach((key) => this.buckets.delete(key));
  }
}

/**
 * Generic Rate Limiter Middleware
 * Can be applied globally or to specific routes
 */
@Injectable()
export class RateLimiterMiddleware implements NestMiddleware {
  constructor(
    private readonly limiter: RateLimiterService,
    private readonly config: ConfigService,
  ) {}

  use(req: Request & { user?: any }, res: Response, next: NextFunction) {
    // Get identifier (user ID or IP address)
    const userId = req.user?.id || req.user?.email;
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    const identifier = userId || ipAddress;

    // Different limits for different endpoints
    const limits = this.getEndpointLimits(req.path);
    if (!limits) {
      // No limit for this endpoint
      return next();
    }

    const { maxRequests, windowSeconds } = limits;
    const refillRate = maxRequests / windowSeconds;

    // Check if allowed
    const isAllowed = this.limiter.isAllowed(identifier, 1, maxRequests, refillRate);

    if (!isAllowed) {
      // Add headers
      res.set('X-RateLimit-Limit', String(maxRequests));
      res.set('X-RateLimit-Remaining', '0');
      res.set('Retry-After', String(Math.ceil(1 / refillRate)));

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Rate limit exceeded. Max ${maxRequests} requests per ${windowSeconds} seconds.`,
          retryAfter: Math.ceil(1 / refillRate),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Add headers
    res.set('X-RateLimit-Limit', String(maxRequests));
    res.set('X-RateLimit-Remaining', String(this.limiter.getRemaining(identifier, refillRate)));

    next();
  }

  /**
   * Define per-endpoint rate limits
   * Stricter for expensive operations
   */
  private getEndpointLimits(path: string): { maxRequests: number; windowSeconds: number } | null {
    // Expensive AI operations - strict limit
    if (path.startsWith('/ai/chat') || path.startsWith('/ai/tutor-chat')) {
      return { maxRequests: 30, windowSeconds: 60 }; // 30/min per user
    }

    if (path.startsWith('/ai/generate-quiz')) {
      return { maxRequests: 10, windowSeconds: 60 }; // 10/min (heavy operation)
    }

    if (path.startsWith('/ai/summarize') || path.startsWith('/ai/collaborative')) {
      return { maxRequests: 20, windowSeconds: 60 }; // 20/min
    }

    // Standard operations - more lenient
    if (path.startsWith('/doubts')) {
      return { maxRequests: 60, windowSeconds: 60 }; // 60/min (normal CRUD)
    }

    if (path.startsWith('/responses')) {
      return { maxRequests: 50, windowSeconds: 60 };
    }

    // Authentication - very strict
    if (path.startsWith('/auth/login') || path.startsWith('/api/auth/login')) {
      return { maxRequests: 5, windowSeconds: 60 }; // 5/min against brute force
    }

    // No limit by default
    return null;
  }
}

/**
 * Specific limiters for different endpoint classes
 */
export const RateLimitConfigs = {
  // AI Endpoints
  AI_CHAT: { maxRequests: 30, windowSeconds: 60 },
  AI_QUIZ: { maxRequests: 10, windowSeconds: 60 },
  AI_GENERAL: { maxRequests: 20, windowSeconds: 60 },

  // Doubt endpoints
  DOUBTS_READ: { maxRequests: 100, windowSeconds: 60 },
  DOUBTS_WRITE: { maxRequests: 20, windowSeconds: 60 },

  // Response endpoints
  RESPONSES_READ: { maxRequests: 100, windowSeconds: 60 },
  RESPONSES_WRITE: { maxRequests: 30, windowSeconds: 60 },

  // Auth endpoints
  AUTH_LOGIN: { maxRequests: 5, windowSeconds: 60 },
  AUTH_REGISTER: { maxRequests: 3, windowSeconds: 60 },

  // File upload
  FILE_UPLOAD: { maxRequests: 10, windowSeconds: 60 },

  // General
  GENERAL: { maxRequests: 100, windowSeconds: 60 },
};

/**
 * Decorator-based rate limiter for specific endpoints
 * Usage: @RateLimit({ maxRequests: 10, windowSeconds: 60 })
 */
export function RateLimit(config: {
  maxRequests: number;
  windowSeconds: number;
  message?: string;
}) {
  return function (target: any, propertyKey: string | symbol, descriptor: PropertyDescriptor) {
    descriptor.value.__rateLimit = config;
    return descriptor;
  };
}
