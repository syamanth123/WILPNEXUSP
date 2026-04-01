import { Body, Controller, Get, Post, Query, UseGuards, Req } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { FacultyService } from "./faculty.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";

@Controller("faculty")
export class FacultyController {
  constructor(private readonly faculty: FacultyService) {}

  @Public()
  @Get("activities")
  async activities(@Query("limit") limit = "5", @Query("email") email?: string) {
    return this.faculty.activities(email || "", Number(limit) || 5);
  }

  @UseGuards(JwtAuthGuard)
  @Post("activities")
  async addActivity(@Body() body: any, @Req() req: any) {
    const facultyId = req?.user?.email || "";
    return this.faculty.addActivity({
      facultyId,
      actionType: body?.action_type,
      doubtTitle: body?.doubt_title,
      doubtId: body?.doubt_id ?? null,
    });
  }

  @Public()
  @Get("stats")
  async stats(@Query("email") email?: string) {
    return this.faculty.stats(email || "");
  }
}
