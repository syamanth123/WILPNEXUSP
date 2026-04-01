import { Injectable, Logger } from '@nestjs/common';

/**
 * Resilience layer for Gemini API calls
 * Implements exponential backoff, jitter, and circuit breaking
 */
@Injectable()
export class AiRetryService {
  private readonly logger = new Logger('AiRetryService');
  private circuitBreakerState = 'CLOSED'; // CLOSED | OPEN | HALF_OPEN
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly failureThreshold = 5; // Open circuit after 5 failures
  private readonly circuitBreakerTimeoutMs = 30 * 1000; // 30 seconds

  /**
   * Execute function with exponential backoff retry
   * Respects circuit breaker pattern
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {},
  ): Promise<T> {
    const {
      maxRetries = 3,
      initialDelayMs = 100,
      maxDelayMs = 5000,
      backoffMultiplier = 2,
      jitterFactor = 0.1,
    } = options;

    // Check circuit breaker
    if (this.circuitBreakerState === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.circuitBreakerTimeoutMs) {
        this.circuitBreakerState = 'HALF_OPEN';
        this.logger.warn('Circuit breaker: HALF_OPEN (attempting recovery)');
      } else {
        throw new Error('Circuit breaker is OPEN - API may be unavailable');
      }
    }

    let lastError: Error | null = null;
    let delayMs = initialDelayMs;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await fn();
        
        // Success resets circuit breaker
        if (this.circuitBreakerState === 'HALF_OPEN') {
          this.circuitBreakerState = 'CLOSED';
          this.failureCount = 0;
          this.logger.warn('Circuit breaker: CLOSED (recovered)');
        }

        if (attempt > 0) {
          this.logger.debug(`✅ Request succeeded on attempt ${attempt + 1}`);
        }

        return result;
      } catch (error: any) {
        lastError = error;
        this.lastFailureTime = Date.now();

        // Check if error is retryable
        const isRetryable = this.isRetryableError(error);
        
        if (!isRetryable) {
          this.logger.warn(`❌ Non-retryable error: ${error.message}`);
          throw error;
        }

        // Increment failure count
        this.failureCount++;
        if (this.failureCount >= this.failureThreshold) {
          this.circuitBreakerState = 'OPEN';
          this.logger.error(
            `🔌 Circuit breaker: OPEN (${this.failureCount} failures)`,
          );
          throw new Error(`Circuit breaker open after ${this.failureCount} failures`);
        }

        if (attempt === maxRetries) {
          this.logger.error(
            `❌ Request failed after ${maxRetries + 1} attempts: ${error.message}`,
          );
          throw lastError;
        }

        // Calculate delay with jitter
        const jitter = 1 + (Math.random() - 0.5) * jitterFactor * 2;
        const nextDelayMs = Math.min(delayMs * backoffMultiplier * jitter, maxDelayMs);

        this.logger.debug(
          `⏳ Retry attempt ${attempt + 1}/${maxRetries}, waiting ${nextDelayMs.toFixed(0)}ms...`,
        );

        await new Promise((resolve) => setTimeout(resolve, nextDelayMs));
        delayMs = nextDelayMs;
      }
    }

    throw lastError || new Error('Request failed');
  }

  /**
   * Determine if error is retryable
   */
  private isRetryableError(error: any): boolean {
    const message = (error?.message || '').toLowerCase();
    const status = error?.status;

    // Non-retryable HTTP statuses
    if (status === 400 || status === 401 || status === 403 || status === 404) {
      return false;
    }

    // Retryable errors
    const retryable = [
      'timeout',
      'econnreset',
      'econnrefused',
      'etimedout',
      '429', // Rate limit
      '500', // Server error
      '502', // Bad gateway
      '503', // Service unavailable
      'socket hang up',
      'read econnreset',
    ];

    return retryable.some((keyword) => message.includes(keyword));
  }

  /**
   * Reset circuit breaker for testing
   */
  resetCircuitBreaker(): void {
    this.circuitBreakerState = 'CLOSED';
    this.failureCount = 0;
    this.lastFailureTime = 0;
    this.logger.log('Circuit breaker reset');
  }

  /**
   * Get circuit breaker status
   */
  getStatus() {
    return {
      state: this.circuitBreakerState,
      failures: this.failureCount,
      threshold: this.failureThreshold,
      isAvailable: this.circuitBreakerState !== 'OPEN',
    };
  }
}

interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  jitterFactor?: number;
}
