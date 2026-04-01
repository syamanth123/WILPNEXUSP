import { Module } from "@nestjs/common";
import { QuizResultsController } from "./quiz-results.controller";
import { QuizResultsService } from "./quiz-results.service";
import { DatabaseModule } from "../database/database.module";
import { GamificationModule } from "../gamification/gamification.module";

@Module({
  imports: [DatabaseModule, GamificationModule],
  controllers: [QuizResultsController],
  providers: [QuizResultsService],
})
export class QuizResultsModule {}
