import { CanActivate, ExecutionContext, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { Observable } from 'rxjs';
import { RateLimiterService } from './rate-limiter.service';
import { ConfigService } from '../config/config.service';

/**
 * NestJS Guard for rate limiting at endpoint level
 * Usage: @UseGuards(RateLimitGuard)
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly limiter: RateLimiterService,
    private config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();

    // Get identifier
    const userId = req.user?.id || req.user?.email;
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    const identifier = userId ? `user:${userId}` : `ip:${ipAddress}`;

    // Get limit config from route metadata (if decorator present)
    const limitConfig = this.getMetadataLimits(context);

    if (!limitConfig) {
      // No rate limit configured for this route
      return true;
    }

    const refillRate = limitConfig.maxRequests / limitConfig.windowSeconds;

    // Check if allowed
    const isAllowed = this.limiter.isAllowed(
      identifier,
      1,
      limitConfig.maxRequests,
      refillRate,
    );

    if (!isAllowed) {
      res.set('X-RateLimit-Limit', String(limitConfig.maxRequests));
      res.set('X-RateLimit-Remaining', '0');
      res.set('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + limitConfig.windowSeconds));

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Rate limit exceeded. Maximum ${limitConfig.maxRequests} requests per ${limitConfig.windowSeconds} seconds.`,
          retryAfter: Math.ceil(1 / refillRate),
        },
        HttpStatus.TOO_MANY_REQUESTS,
        {
          cause: new Error(`Rate limit exceeded for ${identifier}`),
        },
      );
    }

    // Add rate limit headers for successful request
    const remaining = this.limiter.getRemaining(identifier, refillRate);
    res.set('X-RateLimit-Limit', String(limitConfig.maxRequests));
    res.set('X-RateLimit-Remaining', String(remaining));
    res.set('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + limitConfig.windowSeconds));

    return true;
  }

  /**
   * Extract rate limit config from route metadata
   */
  private getMetadataLimits(
    context: ExecutionContext,
  ): { maxRequests: number; windowSeconds: number } | null {
    const handler = context.getHandler();
    const metadata = Reflect.getMetadata('__rateLimit', handler);

    if (metadata) {
      return {
        maxRequests: metadata.maxRequests,
        windowSeconds: metadata.windowSeconds,
      };
    }

    return null;
  }
}

/**
 * Metadata decorator for rate limiting
 * Applied to controller methods
 */
export function RateLimitDecorator(config: {
  maxRequests: number;
  windowSeconds: number;
}): MethodDecorator {
  return function (target: any, propertyKey: string | symbol | undefined, descriptor: PropertyDescriptor) {
    Reflect.defineMetadata('__rateLimit', config, descriptor.value);
    return descriptor;
  };
}
