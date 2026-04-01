import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ResponsesController } from './responses.controller';
import { ResponsesService } from './responses.service';
import { GamificationModule } from '../gamification/gamification.module';

@Module({
  imports: [DatabaseModule, GamificationModule],
  controllers: [ResponsesController],
  providers: [ResponsesService],
})
export class ResponsesModule {}
