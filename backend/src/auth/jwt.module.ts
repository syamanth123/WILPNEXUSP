import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

function parseExpiresInSeconds(value: string | undefined): number {
  // default 7 days
  if (!value) return 7 * 24 * 60 * 60;

  const v = value.trim().toLowerCase();

  // Allow raw seconds: "3600"
  if (/^\d+$/.test(v)) return Number(v);

  // Allow formats: "7d", "12h", "30m"
  const m = v.match(/^(\d+)([smhd])$/);
  if (!m) return 7 * 24 * 60 * 60;

  const num = Number(m[1]);
  const unit = m[2];

  if (unit === 's') return num;
  if (unit === 'm') return num * 60;
  if (unit === 'h') return num * 60 * 60;
  return num * 24 * 60 * 60; // 'd'
}

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-secret',
      signOptions: {
        expiresIn: parseExpiresInSeconds(process.env.JWT_EXPIRES_IN),
      },
    }),
  ],
  exports: [JwtModule],
})
export class AppJwtModule {}
