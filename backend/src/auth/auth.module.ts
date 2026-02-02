import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';

import { AuthController } from './auth.controller';
import { OAuthService } from './oauth.service';
import { JwtStrategy } from './jwt.strategy';
import { AppJwtModule } from './jwt.module';
import { JwtAuthGuard } from './jwt-auth.guard';

import { UsersModule } from '../users/users.module';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [
    AppJwtModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    UsersModule,
    DatabaseModule,
  ],
  controllers: [AuthController],
  providers: [
    OAuthService,
    JwtStrategy,
    JwtAuthGuard,
  ],
  exports: [JwtAuthGuard],
})
export class AuthModule {}
