import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ConfigService } from '../../config/config.service';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly config: ConfigService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http' || !this.config.enableRequestLogging) {
      return next.handle();
    }

    const startedAt = Date.now();
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();

    const method = req?.method || 'UNKNOWN';
    const url = req?.originalUrl || req?.url || '/';

    return next.handle().pipe(
      finalize(() => {
        const durationMs = Date.now() - startedAt;
        const statusCode = Number(res?.statusCode || 200);
        const message = `${method} ${url} ${statusCode} ${durationMs}ms`;

        if (statusCode >= 500) {
          this.logger.error(message);
          return;
        }

        if (statusCode >= 400) {
          this.logger.warn(message);
          return;
        }

        this.logger.log(message);
      }),
    );
  }
}
