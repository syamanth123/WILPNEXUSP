import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config"; // ✅ add

type JwtPayload = {
  sub?: string;
  email?: string;
  role?: string;
  name?: string;

  id?: string;
  user?: { email?: string; role?: string; name?: string };

  iat?: number;
  exp?: number;
};

const ALLOWED_ROLES = new Set([
  "student",
  "faculty",
  "ta",
  "mentor",
  "moderator",
  "admin",
  "professional",
]);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly cfg: ConfigService) {
    const secret = cfg.get<string>("JWT_SECRET") || process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET is required for JwtStrategy");
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ["HS256"],
    });
  }

  async validate(payload: JwtPayload) {
    const rawEmail =
      payload?.email ||
      payload?.user?.email ||
      payload?.sub ||
      payload?.id ||
      "";

    const email = String(rawEmail).toLowerCase().trim();
    if (!email) throw new UnauthorizedException("Invalid token payload");

    const rawRole = String(payload?.role || payload?.user?.role || "student")
      .toLowerCase()
      .trim();

    const role = ALLOWED_ROLES.has(rawRole) ? rawRole : "student";

    const name = String(payload?.name || payload?.user?.name || email).trim();

    return { email, role, name };
  }
}