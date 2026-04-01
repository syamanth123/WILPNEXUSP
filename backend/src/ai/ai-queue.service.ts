import { Injectable, Logger } from '@nestjs/common';

/**
 * Queued request interface for type safety
 */
interface QueuedRequest {
  id: string;
  priority: number; // Higher = more important
  execute: () => Promise<any>;
  resolve: (value: any) => void;
  reject: (error: any) => void;
  createdAt: number;
  startedAt?: number;
}

/**
 * Request queueing system to prevent overwhelming Gemini API
 * Implements priority-based queue with configurable concurrency
 */
@Injectable()
export class AiQueueService {
  private readonly logger = new Logger('AiQueueService');
  private queue: QueuedRequest[] = [];
  private activeRequests = 0;
  private readonly maxConcurrency = 5; // Max 5 parallel Gemini API calls
  private readonly checkIntervalMs = 100;

  constructor() {
    // Process queue periodically
    this.startQueueProcessor();
  }

  /**
   * Enqueue a request with priority
   * Priority: 0=low, 5=normal, 10=high
   */
  async enqueue<T>(
    execute: () => Promise<T>,
    priority: number = 5,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const request: any = {
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        priority,
        execute,
        resolve,
        reject,
        createdAt: Date.now(),
      };

      this.queue.push(request);
      this.queue.sort((a, b) => b.priority - a.priority); // Sort by priority
      this.logger.debug(`Queued request: ${request.id} (priority=${priority}, queueSize=${this.queue.length})`);
    });
  }

  /**
   * Process queue, respecting concurrency limits
   */
  private startQueueProcessor() {
    setInterval(() => {
      while (this.activeRequests < this.maxConcurrency && this.queue.length > 0) {
        const request = this.queue.shift()!;
        this.processRequest(request);
      }

      // Log stats every 10 seconds
      if (Math.random() < 0.1) {
        this.logger.debug(
          `Queue stats: active=${this.activeRequests}, queued=${this.queue.length}, concurrency=${this.maxConcurrency}`,
        );
      }
    }, this.checkIntervalMs);
  }

  /**
   * Execute single request with error handling
   */
  private async processRequest(request: any) {
    this.activeRequests++;
    request.startedAt = Date.now();
    const waitMs = request.startedAt - request.createdAt;

    try {
      this.logger.debug(
        `Executing request: ${request.id} (waited ${waitMs}ms in queue)`,
      );
      const result = await request.execute();
      request.resolve(result);
    } catch (error) {
      this.logger.error(
        `Request failed: ${request.id} - ${(error as Error).message}`,
      );
      request.reject(error);
    } finally {
      this.activeRequests--;
    }
  }

  /**
   * Get queue statistics
   */
  getStats() {
    return {
      activeRequests: this.activeRequests,
      queueLength: this.queue.length,
      maxConcurrency: this.maxConcurrency,
      utilizationPercent: ((this.activeRequests / this.maxConcurrency) * 100).toFixed(1),
    };
  }

  /**
   * Drain queue (wait for all pending requests)
   */
  async drain(): Promise<void> {
    while (this.activeRequests > 0 || this.queue.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    this.logger.log('Queue drained');
  }
}
