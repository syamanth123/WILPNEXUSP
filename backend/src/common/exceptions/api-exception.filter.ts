import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

const AI_TUTOR_GENERAL_PATH_REGEX = /\/ai-tutor\/ask-general$/i;
const AI_TUTOR_GENERAL_FALLBACK_ANSWER =
  'I could not generate a full answer right now. Please try again in a few seconds.';

/**
 * Standard API Error Response Format
 * All errors returned in this consistent format
 */
export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  code: string; // Machine-readable error code (e.g., 'DUPLICATE_DOUBT', 'RATE_LIMIT_EXCEEDED')
  message: string; // Human-readable message
  timestamp: string; // ISO 8601 timestamp
  path: string; // Request path
  method: string; // HTTP method
  details?: Record<string, any>; // Optional context-specific details
  traceId?: string; // For tracking across services (if logging integrated)
}

/**
 * Enumerated Error Codes - Use these instead of magic strings
 */
export enum ApiErrorCode {
  // 400 Bad Request
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_INPUT = 'INVALID_INPUT',
  MISSING_REQUIRED_FIELD = 'MISSING_REQUIRED_FIELD',
  INVALID_FORMAT = 'INVALID_FORMAT',
  DUPLICATE_DOUBT = 'DUPLICATE_DOUBT',

  // 401 Unauthorized
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',

  // 403 Forbidden
  FORBIDDEN = 'FORBIDDEN',
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  ACCESS_DENIED = 'ACCESS_DENIED',

  // 404 Not Found
  NOT_FOUND = 'NOT_FOUND',
  DOUBT_NOT_FOUND = 'DOUBT_NOT_FOUND',
  RESPONSE_NOT_FOUND = 'RESPONSE_NOT_FOUND',
  SUBJECT_NOT_FOUND = 'SUBJECT_NOT_FOUND',
  RESOURCE_NOT_FOUND = 'RESOURCE_NOT_FOUND',

  // 409 Conflict
  CONFLICT = 'CONFLICT',
  ALREADY_EXISTS = 'ALREADY_EXISTS',
  DUPLICATE_ENTRY = 'DUPLICATE_ENTRY',

  // 429 Too Many Requests
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS',

  // 500 Internal Server Error
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  AI_SERVICE_ERROR = 'AI_SERVICE_ERROR',
  FILE_UPLOAD_ERROR = 'FILE_UPLOAD_ERROR',

  // 503 Service Unavailable
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  AI_SERVICE_UNAVAILABLE = 'AI_SERVICE_UNAVAILABLE',
  DATABASE_UNAVAILABLE = 'DATABASE_UNAVAILABLE',
}

/**
 * Custom Exception for standardized error handling
 * Usage: throw new ApiException(ApiErrorCode.DUPLICATE_DOUBT, 'A similar doubt already exists')
 */
export class ApiException extends HttpException {
  constructor(
    public code: ApiErrorCode,
    message: string,
    statusCode: HttpStatus = HttpStatus.BAD_REQUEST,
    public details?: Record<string, any>,
  ) {
    super(message, statusCode);
    this.name = 'ApiException';
  }
}

/**
 * Global Exception Filter
 * Catches all exceptions and returns standardized format
 * Register in main.ts: app.useGlobalFilters(new AllExceptionsFilter(logger))
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  private isAskGeneralRoute(path: string): boolean {
    return AI_TUTOR_GENERAL_PATH_REGEX.test(String(path || ''));
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    // Determine status code
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = ApiErrorCode.INTERNAL_ERROR;
    let message = 'Internal server error';
    let details: Record<string, any> | undefined;

    // Handle custom ApiException
    if (exception instanceof ApiException) {
      statusCode = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;

      this.logger.warn(
        `[${code}] ${message} - ${request.method} ${request.path}`,
      );
    }
    // Handle NestJS HttpException
    else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse() as any;

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (Array.isArray(exceptionResponse?.message)) {
        message = 'Validation failed';
        details = { validationErrors: exceptionResponse.message };
      } else if (typeof exceptionResponse?.message === 'string') {
        message = exceptionResponse.message;
      } else {
        message = exception.message;
      }

      // Map common HTTP exceptions to error codes
      if (statusCode === HttpStatus.BAD_REQUEST) {
        code = ApiErrorCode.VALIDATION_ERROR;
      } else if (statusCode === HttpStatus.UNAUTHORIZED) {
        code = ApiErrorCode.UNAUTHORIZED;
      } else if (statusCode === HttpStatus.FORBIDDEN) {
        code = ApiErrorCode.FORBIDDEN;
      } else if (statusCode === HttpStatus.NOT_FOUND) {
        code = ApiErrorCode.NOT_FOUND;
      } else if (statusCode === HttpStatus.CONFLICT) {
        code = ApiErrorCode.CONFLICT;
      } else if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
        code = ApiErrorCode.RATE_LIMIT_EXCEEDED;
      }

      this.logger.warn(
        `[${code}] ${message} - ${request.method} ${request.path}`,
      );
    }
    // Handle standard JavaScript errors
    else if (exception instanceof Error) {
      // Check specific error types
      if (exception.name === 'ValidationError') {
        statusCode = HttpStatus.BAD_REQUEST;
        code = ApiErrorCode.VALIDATION_ERROR;
      } else if (exception.name === 'SyntaxError') {
        statusCode = HttpStatus.BAD_REQUEST;
        code = ApiErrorCode.INVALID_FORMAT;
      } else if (exception.name === 'TypeError') {
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        code = ApiErrorCode.INTERNAL_ERROR;
      }

      message = exception.message || message;

      this.logger.error(
        `[${code}] ${exception.stack || message} - ${request.method} ${request.path}`,
      );
    } else {
      // Unknown exception type
      this.logger.error(
        `Unknown exception type: ${typeof exception} - ${JSON.stringify(exception)}`,
      );
    }

    if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
      message = 'Internal server error';
    }

    const normalizedPath = String(request.path || request.url || '');
    if (statusCode >= 500 && this.isAskGeneralRoute(normalizedPath)) {
      this.logger.warn(
        `[AI_TUTOR_GENERAL_GRACEFUL_FALLBACK] Converted ${statusCode} to 200 for ${request.method} ${normalizedPath}`,
      );

      response.status(HttpStatus.OK).json({
        success: true,
        data: {
          answer: AI_TUTOR_GENERAL_FALLBACK_ANSWER,
          answerType: 'general',
          provider: 'fallback',
          degraded: true,
        },
        timestamp: new Date().toISOString(),
        path: normalizedPath,
      });
      return;
    }

    // Build response
    const errorResponse: ApiErrorResponse = {
      success: false,
      statusCode,
      code,
      message,
      timestamp: new Date().toISOString(),
      path: request.path,
      method: request.method,
      ...(details && { details }),
    };

    response.status(statusCode).json(errorResponse);
  }
}

/**
 * Decorator to catch and convert exceptions to ApiException
 * Usage:
 * @CatchExceptions()
 * async someMethod() { ... }
 */
export function CatchExceptions(defaultCode = ApiErrorCode.INTERNAL_ERROR) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      try {
        return await originalMethod.apply(this, args);
      } catch (error: any) {
        if (error instanceof ApiException) {
          throw error; // Already formatted
        }

        // Convert to ApiException
        throw new ApiException(
          defaultCode,
          error.message || 'An error occurred',
          HttpStatus.INTERNAL_SERVER_ERROR,
          { originalError: error.name },
        );
      }
    };

    return descriptor;
  };
}

/**
 * Common error throwing helpers
 */
export class ApiErrors {
  static notFound(resource: string, id?: string) {
    const message = id ? `${resource} with ID ${id} not found` : `${resource} not found`;
    throw new ApiException(
      ApiErrorCode.NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
      { resource, id },
    );
  }

  static unauthorized(message = 'Unauthorized access') {
    throw new ApiException(
      ApiErrorCode.UNAUTHORIZED,
      message,
      HttpStatus.UNAUTHORIZED,
    );
  }

  static forbidden(reason?: string) {
    const message = reason ? `Access denied: ${reason}` : 'You do not have permission to perform this action';
    throw new ApiException(
      ApiErrorCode.FORBIDDEN,
      message,
      HttpStatus.FORBIDDEN,
      { reason },
    );
  }

  static validation(field: string, error: string) {
    throw new ApiException(
      ApiErrorCode.VALIDATION_ERROR,
      `Validation failed for field: ${field}`,
      HttpStatus.BAD_REQUEST,
      { field, error },
    );
  }

  static duplicate(resource: string, key: string, value: any) {
    throw new ApiException(
      ApiErrorCode.DUPLICATE_ENTRY,
      `${resource} with ${key} '${value}' already exists`,
      HttpStatus.CONFLICT,
      { resource, key, value },
    );
  }

  static rateLimit(retryAfter: number) {
    throw new ApiException(
      ApiErrorCode.RATE_LIMIT_EXCEEDED,
      `Too many requests. Please try again after ${retryAfter} seconds.`,
      HttpStatus.TOO_MANY_REQUESTS,
      { retryAfter },
    );
  }

  static aiServiceError( error: string) {
    throw new ApiException(
      ApiErrorCode.AI_SERVICE_ERROR,
      `AI service error: ${error}`,
      HttpStatus.BAD_GATEWAY,
      { aiError: error },
    );
  }

  static databaseError(error?: string) {
    throw new ApiException(
      ApiErrorCode.DATABASE_ERROR,
      'Database operation failed',
      HttpStatus.INTERNAL_SERVER_ERROR,
      { error: error?.slice(0, 200) }, // Limit error detail exposure
    );
  }
}
