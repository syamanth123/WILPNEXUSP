import { Module } from '@nestjs/common';
import { SubjectsController, AdminSubjectsController } from './subjects.controller';
import { SubjectsService } from './subjects.service';
import { DatabaseModule } from '../database/database.module';
import { RolesGuard } from '../auth/roles.guard';

@Module({
  imports: [DatabaseModule],
  controllers: [SubjectsController, AdminSubjectsController],
  providers: [SubjectsService, RolesGuard],
  exports: [SubjectsService],
})
export class SubjectsModule {}
