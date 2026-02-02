import {
  Controller,
  Get,
  Inject,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Pool } from 'pg';
import type { Request, Response } from 'express';
import { JwtService } from '@nestjs/jwt';

import { OAuthService } from './oauth.service';
import { UsersService } from '../users/users.service';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject('PG_POOL') private readonly db: Pool,
    private readonly jwt: JwtService,
    private readonly oauth: OAuthService,
    private readonly users: UsersService,
  ) {}

  /**
   * ✅ Keep your existing mock-login
   * GET /auth/mock-login?role=faculty
   */
  @Get('mock-login')
  async mockLogin(@Query('role') role?: string) {
    const r = (role || '').toLowerCase().trim();

    // If a role is provided, try to fetch a user with that role
    if (r) {
      const result = await this.db.query(
        `
        SELECT
          email AS id,
          name,
          COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
          job_title AS "jobTitle",
          industry,
          role
        FROM users
        WHERE LOWER(role) = $1
        ORDER BY RANDOM()
        LIMIT 1;
        `,
        [r],
      );

      if (result.rows[0]) return result.rows[0];

      // fallback when no user exists for that role
      return {
        id: `${r}@wilp.demo`,
        name: `${r.toUpperCase()} Demo`,
        avatar: (r[0] || 'D').toUpperCase(),
        jobTitle: r === 'faculty' ? 'Assistant Professor' : 'User',
        industry: 'WILP',
        role: r,
      };
    }

    // Original behavior: random user
    const result = await this.db.query(`
      SELECT
        email AS id,
        name,
        COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
        job_title AS "jobTitle",
        industry,
        role
      FROM users
      ORDER BY RANDOM()
      LIMIT 1;
    `);

    if (!result.rows[0]) {
      return {
        id: 'demo@wilp.com',
        name: 'Demo User',
        avatar: 'D',
        jobTitle: 'Student',
        industry: 'WILP',
        role: 'student',
      };
    }

    return result.rows[0];
  }

  /**
   * ✅ OAuth2 SSO Login
   * GET /auth/sso/login
   * - creates CSRF state
   * - stores it in httpOnly cookie
   * - redirects to provider
   */
  @Get('sso/login')
  async ssoLogin(@Res() res: Response) {
    const state = this.oauth.createState();

    res.cookie('oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
    });

    const url = this.oauth.getAuthorizationUrl(state);
    return res.redirect(url);
  }

  /**
   * ✅ OAuth2 Callback
   * GET /auth/sso/callback?code=...&state=...
   * - validates state cookie
   * - exchanges code for access token
   * - fetches user profile from provider
   * - upserts user into DB
   * - signs JWT and redirects to frontend with token
   */
  @Get('sso/callback')
  async ssoCallback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
  ) {
    const cookieState = (req as any).cookies?.oauth_state;

    if (!code) throw new UnauthorizedException('Missing code');
    if (!state || !cookieState || state !== cookieState) {
      throw new UnauthorizedException('Invalid state');
    }

    // 1) exchange code -> access token
    const accessToken = await this.oauth.exchangeCodeForToken(code);

    // 2) fetch userinfo
    const profile = await this.oauth.fetchUserInfo(accessToken);
    if (!profile.email) throw new UnauthorizedException('No email from provider');

    // 3) upsert DB user
    const dbUser = await this.users.upsertFromSSO({
      email: profile.email,
      name: profile.name,
      avatar: profile.picture ? profile.name?.slice(0, 1).toUpperCase() : null,
    });

    // 4) sign jwt
    const token = this.jwt.sign({
      sub: dbUser.id, // email
      role: dbUser.role,
      name: dbUser.name,
    });

    // clear cookie state
    res.clearCookie('oauth_state');

    // 5) redirect to frontend
    const frontend = process.env.FRONTEND_URL || 'http://localhost:8080';
    return res.redirect(`${frontend}/?token=${encodeURIComponent(token)}`);
  }

  /**
   * ✅ Frontend calls this after storing token
   * GET /auth/me  (Authorization: Bearer <token>)
   */
  @Get('me')
  async me(@Req() req: Request) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;

    if (!token) throw new UnauthorizedException('Missing token');

    let payload: any;
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }

    const user = await this.users.findByEmail(payload.sub);
    if (!user) throw new UnauthorizedException('User not found');

    return user;
  }
}
