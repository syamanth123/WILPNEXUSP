import { Module } from '@nestjs/common';
import { CacheService } from './cache.service';

/**
 * CacheModule - Provides in-memory caching service
 * 
 * Usage in AppModule:
 * @Module({
 *   imports: [CacheModule],
 *   ...
 * })
 * export class AppModule {}
 * 
 * Usage in services:
 * @Injectable()
 * export class SubjectsService {
 *   constructor(
 *     private cache: CacheService,
 *     private db: PrismaService,
 *   ) {}
 * 
 *   async getAllSubjects() {
 *     const cached = this.cache.get<Subject[]>('subjects:all');
 *     if (cached) return cached;
 * 
 *     const subjects = await this.db.subject.findMany();
 *     this.cache.set('subjects:all', subjects, 3600);
 *     return subjects;
 *   }
 * }
 */
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
