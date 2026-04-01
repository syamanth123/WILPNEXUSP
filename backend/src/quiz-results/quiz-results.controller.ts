import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { QuizResultsService } from "./quiz-results.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Public } from "../auth/public.decorator";

@Controller("quiz-results")
@UseGuards(JwtAuthGuard)
export class QuizResultsController {
  constructor(private readonly svc: QuizResultsService) {}

  @Public()
  @Get()
  findAll(@Query("student_name") studentName?: string) {
    return this.svc.findAll(studentName);
  }

  @Post()
  create(
    @CurrentUser() user: any,
    @Body()
    body: {
      student_name: string;
      workspace: string;
      score: number;
      total_questions: number;
      percentage: number;
      recommendation_level: string;
    },
  ) {
    return this.svc.create(body, user?.email);
  }

  /* â”€â”€ Faculty feedback per quiz result â”€â”€ */

  @Public()
  @Get(":id/feedback")
  getFeedback(@Param("id") id: string) {
    return this.svc.getFeedback(id);
  }

  @Post(":id/feedback")
  addFeedback(
    @Param("id") id: string,
    @Body()
    body: {
      faculty_name: string;
      feedback_text: string;
      resources?: string;
      flag?: string;
    },
  ) {
    return this.svc.addFeedback(id, body);
  }

  @Patch("feedback/:feedbackId")
  updateFeedback(
    @Param("feedbackId") feedbackId: string,
    @Body()
    body: {
      feedback_text?: string;
      resources?: string;
      flag?: string;
    },
  ) {
    return this.svc.updateFeedback(feedbackId, body);
  }

  @Delete("feedback/:feedbackId")
  deleteFeedback(@Param("feedbackId") feedbackId: string) {
    return this.svc.deleteFeedback(feedbackId);
  }
}
