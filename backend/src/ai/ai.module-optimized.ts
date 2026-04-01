import { Module } from '@nestjs/common';
import { AiServiceOptimized } from './ai-service-optimized';
import { AiCacheService } from './ai-cache.service';
import { AiQueueService } from './ai-queue.service';
import { AiRetryService } from './ai-retry.service';
import { AiMonitoringService } from './ai-monitoring.service';
import { AiController } from './ai.controller';

/**
 * Optimized AI Module
 * Includes all production features:
 * - Multi-tier caching
 * - Request queueing
 * - Exponential backoff with circuit breaker
 * - Response streaming
 * - Monitoring and logging
 */
@Module({
  providers: [
    AiServiceOptimized,
    AiCacheService,
    AiQueueService,
    AiRetryService,
    AiMonitoringService,
  ],
  controllers: [AiController],
  exports: [AiServiceOptimized, AiMonitoringService],
})
export class AiModuleOptimized {}
