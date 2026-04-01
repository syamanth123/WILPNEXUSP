import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { BookmarksService } from './bookmarks.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('bookmarks')
@UseGuards(JwtAuthGuard)
export class BookmarksController {
  constructor(private readonly svc: BookmarksService) {}

  /** GET /bookmarks?type=doubt */
  @Get()
  async list(@CurrentUser() user: any, @Query('type') targetType?: string) {
    return this.svc.list(user.email, targetType);
  }

  /** GET /bookmarks/counts */
  @Get('counts')
  async counts(@CurrentUser() user: any) {
    return this.svc.counts(user.email);
  }

  /** GET /bookmarks/check?target_type=doubt&target_id=xxx */
  @Get('check')
  async check(
    @CurrentUser() user: any,
    @Query('target_type') targetType: string,
    @Query('target_id') targetId: string,
  ) {
    return this.svc.isBookmarked(user.email, targetType, targetId);
  }

  /** POST /bookmarks/toggle — add or remove bookmark */
  @Post('toggle')
  async toggle(
    @Body() body: { target_type: string; target_id: string; note?: string },
    @CurrentUser() user: any,
  ) {
    return this.svc.toggle(user.email, body.target_type, body.target_id, body.note);
  }

  /** DELETE /bookmarks/:id */
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.remove(user.email, id);
  }
}
