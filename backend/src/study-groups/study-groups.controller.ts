import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { StudyGroupsService } from './study-groups.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('study-groups')
@UseGuards(JwtAuthGuard)
export class StudyGroupsController {
  constructor(private readonly svc: StudyGroupsService) {}

  /** GET /study-groups?workspace=mathematics */
  @Get()
  async list(@Query('workspace') workspace: string | undefined, @CurrentUser() user: any) {
    return this.svc.findAll({ email: user.email, role: user.role }, workspace);
  }

  /** GET /study-groups/me — user's joined groups */
  @Get('me')
  async myGroups(@CurrentUser() user: any) {
    return this.svc.myGroups({ email: user.email, role: user.role });
  }

  /** GET /study-groups/created/me — groups created by current user */
  @Get('created/me')
  async createdByMe(@CurrentUser() user: any, @Query('workspace') workspace?: string) {
    return this.svc.createdByMe({ email: user.email, role: user.role }, workspace);
  }

  /** GET /study-groups/:id */
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.findOne(id, { email: user.email, role: user.role });
  }

  /** POST /study-groups — create a new group */
  @Post()
  async create(
    @Body() body: { name: string; description?: string; subject?: string; workspace?: string; topics?: string[]; max_members?: number; is_public?: boolean },
    @CurrentUser() user: any,
  ) {
    return this.svc.create(body, { email: user.email, name: user.name, role: user.role });
  }

  /** POST /study-groups/:id/join */
  @Post(':id/join')
  async join(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.join(id, { email: user.email, name: user.name, role: user.role });
  }

  /** DELETE /study-groups/:id/leave */
  @Delete(':id/leave')
  async leave(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.leave(id, { email: user.email, role: user.role });
  }

  /** POST /study-groups/:id/messages */
  @Post(':id/messages')
  async postMessage(
    @Param('id') id: string,
    @Body() body: { content: string },
    @CurrentUser() user: any,
  ) {
    return this.svc.postMessage(id, { email: user.email, name: user.name, role: user.role }, body.content);
  }
}
