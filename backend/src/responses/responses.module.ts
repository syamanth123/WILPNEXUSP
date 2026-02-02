import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ResponsesController } from './responses.controller';
import { ResponsesService } from './responses.service';

@Module({
  imports: [DatabaseModule], // ✅ gives access to PG_POOL
  controllers: [ResponsesController],
  providers: [ResponsesService],
})
export class ResponsesModule {}
