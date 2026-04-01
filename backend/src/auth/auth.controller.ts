import {
  Controller,
  Get,
  Post,
  Inject,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { Pool } from "pg";
import { JwtService } from "@nestjs/jwt";
import { AuthGuard } from "@nestjs/passport";

import { OAuthService } from "./oauth.service";
import { UsersService } from "../users/users.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { Public } from "./public.decorator";

type Role = "student" | "faculty" | "admin" | "ta" | "mentor" | "moderator";

@Controller("auth")
export class AuthController {
  constructor(
    @Inject("PG_POOL") private readonly db: Pool,
    private readonly jwt: JwtService,
    private readonly oauth: OAuthService,
    private readonly users: UsersService,
  ) {}

  // -------------------------
  // ✅ DEV mock-login — DISABLED in production
  // -------------------------
  @Public()
  @Get("mock-login")
  async mockLogin(@Query("role") role?: string) {
    if (process.env.NODE_ENV === "production") {
      throw new BadRequestException(
        "Mock login is disabled in production. Use SAML or OAuth.",
      );
    }

    const r = String(role || "student").toLowerCase().trim();

    const finalRole: Role =
      r === "faculty"
        ? "faculty"
        : r === "admin"
        ? "admin"
        : r === "ta"
        ? "ta"
        : r === "mentor"
        ? "mentor"
        : r === "moderator"
        ? "moderator"
        : "student";

    try {
      const result = await this.db.query(
        `
        SELECT
          email,
          email AS id,
          name,
          COALESCE(avatar, SUBSTRING(name FROM 1 FOR 1)) AS avatar,
          job_title AS "jobTitle",
          industry,
          role
        FROM users
        WHERE LOWER(role) = LOWER($1)
        ORDER BY RANDOM()
        LIMIT 1;
        `,
        [finalRole],
      );

      if (result.rowCount === 0) {
        throw new BadRequestException(
          `No user found in DB with role=${finalRole}. Seed a user first in users table.`,
        );
      }

      const user = result.rows[0];

      const token = this.jwt.sign({
        sub: user.email,
        email: user.email,
        role: user.role,
        name: user.name,
      });

      return { token, user };
    } catch (err: any) {
      // Fallback to mock data if database is unavailable
      console.warn("Database error in mock-login, using fallback:", err.message);
      
      const mockUsers = {
        student: {
          id: "mock-student-1",
          email: "student@example.com",
          name: "John Student",
          role: "student",
          avatar: "J",
          jobTitle: null,
          industry: null,
        },
        faculty: {
          id: "mock-faculty-1",
          email: "faculty@example.com",
          name: "Dr. Sarah Chen",
          role: "faculty",
          avatar: "S",
          jobTitle: "Associate Professor",
          industry: null,
        },
        mentor: {
          id: "mock-mentor-1",
          email: "mentor@example.com",
          name: "Jane Mentor",
          role: "mentor",
          avatar: "J",
          jobTitle: "Senior Engineer",
          industry: "Tech",
        },
        admin: {
          id: "mock-admin-1",
          email: "admin@example.com",
          name: "Admin User",
          role: "admin",
          avatar: "A",
          jobTitle: null,
          industry: null,
        },
        ta: {
          id: "mock-ta-1",
          email: "ta@example.com",
          name: "Teaching Assistant",
          role: "ta",
          avatar: "T",
          jobTitle: "TA",
          industry: null,
        },
        moderator: {
          id: "mock-moderator-1",
          email: "moderator@example.com",
          name: "Moderator",
          role: "moderator",
          avatar: "M",
          jobTitle: null,
          industry: null,
        },
      };

      const user = mockUsers[finalRole] || mockUsers.student;

      const token = this.jwt.sign({
        sub: user.email,
        email: user.email,
        role: user.role,
        name: user.name,
      });

      return { token, user };
    }
  }

  // -------------------------
  // ✅ OAuth SSO
  // -------------------------
  @Public()
  @Get("sso/login")
  async ssoLogin(@Res() res: any) {
    const state = this.oauth.createState();

    res.cookie("oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    const url = this.oauth.getAuthorizationUrl(state);
    return res.redirect(url);
  }

  @Public()
  @Get("sso/callback")
  async ssoCallback(
    @Req() req: any,
    @Res() res: any,
    @Query("code") code?: string,
    @Query("state") state?: string,
  ) {
    const cookieState = req?.cookies?.oauth_state;

    if (!code) throw new UnauthorizedException("Missing code");
    if (!state || !cookieState || state !== cookieState) {
      throw new UnauthorizedException("Invalid state");
    }

    const accessToken = await this.oauth.exchangeCodeForToken(code);
    const profile = await this.oauth.fetchUserInfo(accessToken);
    if (!profile?.email) throw new UnauthorizedException("No email from provider");

    const email = String(profile.email).toLowerCase().trim();

    const dbUser = await this.users.upsertFromSSO({
      email,
      name: profile.name,
      avatar: profile.name?.slice(0, 1)?.toUpperCase() || "U",
    });

    const token = this.jwt.sign({
      sub: email,
      email,
      role: dbUser.role,
      name: dbUser.name,
    });

    res.clearCookie("oauth_state");

    const frontend = process.env.FRONTEND_URL || "http://127.0.0.1:5173";
    return res.redirect(`${frontend}/?token=${encodeURIComponent(token)}`);
  }

  // -------------------------
  // ✅ BITS SAML SSO (requires saml strategy)
  // -------------------------
  @Public()
  @Get("saml/login")
  @UseGuards(AuthGuard("saml"))
  async samlLogin() {}

  @Public()
  @Post("saml/callback")
  @UseGuards(AuthGuard("saml"))
  async samlCallbackPost(@Req() req: any, @Res() res: any) {
    return this.finishSaml(req, res);
  }

  @Public()
  @Get("saml/callback")
  @UseGuards(AuthGuard("saml"))
  async samlCallbackGet(@Req() req: any, @Res() res: any) {
    return this.finishSaml(req, res);
  }

  private async finishSaml(req: any, res: any) {
    const profile = req.user;

    const email =
      profile?.email ||
      profile?.mail ||
      profile?.["urn:oid:0.9.2342.19200300.100.1.3"] ||
      profile?.nameID;

    const name =
      profile?.name ||
      profile?.displayName ||
      profile?.cn ||
      (email ? String(email).split("@")[0] : "User");

    if (!email) throw new UnauthorizedException("No email from SAML profile");

    const dbUser = await this.users.upsertFromSSO({
      email: String(email).toLowerCase().trim(),
      name: String(name),
      avatar: String(name)?.slice(0, 1)?.toUpperCase() || "U",
    });

    const token = this.jwt.sign({
      sub: dbUser.email,
      email: dbUser.email,
      role: dbUser.role,
      name: dbUser.name,
    });

    const frontend = process.env.FRONTEND_URL || "http://127.0.0.1:5173";
    return res.redirect(`${frontend}/?token=${encodeURIComponent(token)}`);
  }

  // -------------------------
  // ✅ JWT /me
  // -------------------------
  @UseGuards(JwtAuthGuard)
  @Get("me")
  async me(@Req() req: any) {
    const email = String(req?.user?.email || "").toLowerCase().trim();
    if (!email) throw new UnauthorizedException("Invalid token payload");

    const user = await this.users.findByEmail(email);
    if (!user) throw new UnauthorizedException("User not found");

    return user;
  }
}
