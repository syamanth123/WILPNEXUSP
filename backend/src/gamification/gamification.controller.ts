import { Controller, Get, Param, Post, Body, Query, UseGuards } from '@nestjs/common';
import { GamificationService } from './gamification.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';

@Controller('gamification')
@UseGuards(JwtAuthGuard)
export class GamificationController {
  constructor(private readonly svc: GamificationService) {}

  /** GET /gamification/me — current user's XP, badges, streak */
  @Get('me')
  async myProfile(@CurrentUser() user: any) {
    return this.svc.getProfile(user.email);
  }

  /** GET /gamification/profile/:email — anyone's XP profile */
  @Public()
  @Get('profile/:email')
  async userProfile(@Param('email') email: string) {
    return this.svc.getProfile(email);
  }

  /** GET /gamification/leaderboard?limit=20 */
  @Public()
  @Get('leaderboard')
  async leaderboard(@Query('limit') limit = '20') {
    return this.svc.leaderboard(Number(limit) || 20);
  }

  /** GET /gamification/badges — all available badges */
  @Public()
  @Get('badges')
  async allBadges() {
    return this.svc.allBadges();
  }

  /** POST /gamification/award — manually award XP (for integration) */
  @Post('award')
  async awardXP(
    @Body() body: { action: string; metadata?: Record<string, any> },
    @CurrentUser() user: any,
  ) {
    return this.svc.awardXP(user.email, body.action, body.metadata || {});
  }
}
