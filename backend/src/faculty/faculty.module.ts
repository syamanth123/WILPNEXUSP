import { Module } from "@nestjs/common";
import { FacultyController } from "./faculty.controller";
import { FacultyService } from "./faculty.service";
import { DatabaseModule } from "../database/database.module";

@Module({
  imports: [DatabaseModule], // ✅ REQUIRED so PG_POOL is available here
  controllers: [FacultyController],
  providers: [FacultyService],
  exports: [FacultyService], // ✅ optional (safe) if other modules want FacultyService
})
export class FacultyModule {}
