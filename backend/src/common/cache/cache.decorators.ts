import { createParamDecorator, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { CacheService } from './cache.service';

/**
 * Decorator to cache method results automatically
 * 
 * Usage:
 * @Cacheable('subjects:all', 3600)
 * async getAllSubjects() { ... }
 * 
 * @Cacheable('doubt:{id}:details', 300, ['id'])
 * async getDoubt(@Param('id') id: string) { ... }
 */
export function Cacheable(
  cacheKey: string,
  ttlSeconds: number = 300,
  paramNames: string[] = [],
) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const cache = this.cache as CacheService;
      if (!cache) {
        console.warn(`Cache service not injected in ${target.constructor.name}`);
        return originalMethod.apply(this, args);
      }

      // Dynamic cache key with parameter substitution
      let finalKey = cacheKey;
      for (let i = 0; i < paramNames.length; i++) {
        finalKey = finalKey.replace(`{${paramNames[i]}}`, args[i]);
      }

      // Try cache first
      const cached = cache.get(finalKey);
      if (cached !== undefined) {
        return cached;
      }

      // Compute and cache
      const result = await originalMethod.apply(this, args);
      cache.set(finalKey, result, ttlSeconds);

      return result;
    };

    return descriptor;
  };
}

/**
 * Decorator to invalidate cache keys
 * Applied on methods that modify data (create, update, delete)
 * 
 * Usage:
 * @InvalidateCache('subjects:all')
 * async createSubject() { ... }
 * 
 * @InvalidateCache(['subjects:all', 'dashboard:*'])
 * async updateSubject() { ... }
 */
export function InvalidateCache(patterns: string | string[]) {
  const patternArray = Array.isArray(patterns) ? patterns : [patterns];

  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const cache = this.cache as CacheService;

      // Execute method first
      const result = await originalMethod.apply(this, args);

      // Then invalidate caches
      if (cache) {
        for (const pattern of patternArray) {
          cache.invalidatePattern(pattern);
        }
      }

      return result;
    };

    return descriptor;
  };
}

/**
 * Decorator to mark a method as cacheable with automatic key generation
 * Key is generated from method name and all parameters
 * 
 * Usage:
 * @AutoCache(600)
 * async getUserPreferences(userId: string, category: string) { ... }
 * // Auto-generates: 'getUserPreferences:userId:category'
 */
export function AutoCache(ttlSeconds: number = 300) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const cache = this.cache as CacheService;
      if (!cache) {
        return originalMethod.apply(this, args);
      }

      // Generate cache key from method name and arguments
      const cacheKey = `${propertyKey}:${args.join(':')}`;

      const cached = cache.get(cacheKey);
      if (cached !== undefined) {
        return cached;
      }

      const result = await originalMethod.apply(this, args);
      cache.set(cacheKey, result, ttlSeconds);

      return result;
    };

    return descriptor;
  };
}

/**
 * Extract cache-related query parameters @Query decorator
 * 
 * Usage:
 * @Get('subjects')
 * async getSubjects(@CacheQuery() cacheQuery: CacheQueryDto) {
 *   if (cacheQuery.noCache) {
 *     // Bypass cache
 *   }
 * }
 */
export const CacheQuery = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return {
      noCache: request.query.noCache === 'true',
      cacheTtl: request.query.cacheTtl
        ? parseInt(request.query.cacheTtl)
        : undefined,
    };
  },
);

/**
 * Conditional caching based on response status
 * 
 * Usage:
 * @CacheIf(response => response.success)
 * async riskyOperation() { ... }
 * // Only caches if response.success is true
 */
export function CacheIf(
  condition: (result: any) => boolean,
  ttlSeconds: number = 300,
  cacheKeyFn?: (args: any[]) => string,
) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const cache = this.cache as CacheService;
      const cacheKey =
        cacheKeyFn?.(args) || `${propertyKey}:${args.join(':')}`;

      if (cache) {
        const cached = cache.get(cacheKey);
        if (cached !== undefined) {
          return cached;
        }
      }

      const result = await originalMethod.apply(this, args);

      // Only cache if condition is met
      if (condition(result) && cache) {
        cache.set(cacheKey, result, ttlSeconds);
      }

      return result;
    };

    return descriptor;
  };
}
