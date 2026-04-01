import { Module, Global } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule } from "@nestjs/config"; // ✅ add

import { AuthController } from "./auth.controller";
import { OAuthService } from "./oauth.service";
import { JwtStrategy } from "./jwt.strategy";
import { AppJwtModule } from "./jwt.module";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";

import { UsersModule } from "../users/users.module";
import { DatabaseModule } from "../database/database.module";

// ✅ SAML
import { SamlStrategy } from "./saml.strategy";
import { SamlAuthGuard } from "./saml-auth.guard";
import { SamlController } from "./saml.controller";

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }), // ✅ add (safe, global)
    AppJwtModule,
    PassportModule.register({
      defaultStrategy: "jwt",
      session: false,
    }),
    UsersModule,
    DatabaseModule,
  ],
  controllers: [AuthController, SamlController],
  providers: [
    OAuthService,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,

    // ✅ SAML providers
    SamlStrategy,
    SamlAuthGuard,
  ],
  exports: [JwtAuthGuard, RolesGuard],
})
export class AuthModule {}