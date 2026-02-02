import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * ✅ GET /users/me
   * Requires Authorization: Bearer <token>
   */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: Request) {
    const user = (req as any).user; // from JwtStrategy.validate()
    const email = user?.id;
    return this.users.findByEmail(email);
  }

  /**
   * ✅ GET /users/me/stats
   * Requires Authorization: Bearer <token>
   */
  @UseGuards(JwtAuthGuard)
  @Get('me/stats')
  async myStats(@Req() req: Request) {
    const user = (req as any).user;
    const email = user?.id;
    return this.users.getStats(email);
  }
}
