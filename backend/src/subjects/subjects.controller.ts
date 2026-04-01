import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SubjectsService } from './subjects.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('subjects')
@UseGuards(JwtAuthGuard)
export class SubjectsController {
  constructor(private readonly subjects: SubjectsService) {}

  @Get()
  async list() {
    return this.subjects.listActive();
  }

  @Get('me')
  async me(@CurrentUser() user: any) {
    return this.subjects.getMySubjects(user);
  }

  // Faculty/TA/Mentor can self manage; students cannot
  @Put('me')
  async setMe(@CurrentUser() user: any, @Body() body: any) {
    const subjectIds = Array.isArray(body?.subjectIds) ? body.subjectIds : [];
    return this.subjects.setMySubjects(user, subjectIds);
  }
}

// Admin endpoints kept under /admin to make intent clear
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminSubjectsController {
  constructor(private readonly subjects: SubjectsService) {}

  @Get('users/:email/subjects')
  @Roles('admin')
  async getUserSubjects(
    @CurrentUser() admin: any,
    @Param('email') email: string,
    @Query('role') role: string,
  ) {
    const targetRole = String(role || '').toLowerCase().trim();
    const normalized = targetRole === 'faculty' ? 'faculty' : 'student';
    return this.subjects.adminGetUserSubjects(admin, email, normalized as any);
  }

  @Put('users/:email/subjects')
  @Roles('admin')
  async setUserSubjects(
    @CurrentUser() admin: any,
    @Param('email') email: string,
    @Query('role') role: string,
    @Body() body: any,
  ) {
    const targetRole = String(role || '').toLowerCase().trim();
    const normalized = targetRole === 'faculty' ? 'faculty' : 'student';
    const subjectIds = Array.isArray(body?.subjectIds) ? body.subjectIds : [];
    return this.subjects.adminSetUserSubjects(admin, email, normalized as any, subjectIds);
  }
}
