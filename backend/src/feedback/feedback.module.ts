import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';

import { FeedbackController } from './feedback.controller';
import { ResponseFeedbackController } from './response-feedback.controller';
import { FeedbackService } from './feedback.service';

@Module({
  imports: [DatabaseModule],
  controllers: [FeedbackController, ResponseFeedbackController],
  providers: [FeedbackService],
})
export class FeedbackModule {}
