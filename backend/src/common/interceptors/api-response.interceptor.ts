import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  data: T;
  timestamp: string;
  path: string;
}

@Injectable()
export class ApiResponseInterceptor<T>
  implements NestInterceptor<T, T | ApiSuccessResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<T | ApiSuccessResponse<T>> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const path = request?.originalUrl || request?.url || '';

    return next.handle().pipe(
      map((data) => {
        if (data === undefined || data === null) {
          return data as T;
        }

        if (typeof data === 'object' && data !== null) {
          const payload = data as Record<string, unknown>;

          if (
            Object.prototype.hasOwnProperty.call(payload, 'success') ||
            Object.prototype.hasOwnProperty.call(payload, 'statusCode')
          ) {
            return data;
          }
        }

        return {
          success: true,
          data,
          timestamp: new Date().toISOString(),
          path,
        };
      }),
    );
  }
}
