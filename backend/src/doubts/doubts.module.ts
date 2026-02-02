import { Module } from '@nestjs/common';
import { DoubtsController } from './doubts.controller';
import { DoubtsService } from './doubts.service';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [DoubtsController],
  providers: [DoubtsService],
})
export class DoubtsModule {}
