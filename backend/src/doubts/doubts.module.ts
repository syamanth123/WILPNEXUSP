import { Module } from '@nestjs/common';
import { DoubtsController } from './doubts.controller';
import { DoubtsService } from './doubts.service';
import { DatabaseModule } from '../database/database.module';
import { GamificationModule } from '../gamification/gamification.module';

@Module({
  imports: [DatabaseModule, GamificationModule],
  controllers: [DoubtsController],
  providers: [DoubtsService],
})
export class DoubtsModule {}
