import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Public } from './public.decorator';
import { UsersService } from '../users/users.service';
import { SamlAuthGuard } from './saml-auth.guard';

@Controller('auth')
export class SamlController {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  /**
   * ✅ SP Metadata (minimal but valid for Phase-1)
   * GET /api/auth/saml/metadata
   */
  @Public()
  @Get('saml/metadata')
  metadata(@Res() res: any) {
    const entityId = process.env.SAML_SP_ENTITY_ID!;
    const callbackUrl = process.env.SAML_CALLBACK_URL!;

    // Minimal SP metadata (no signing cert required for Phase-1 demo)
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">
  <SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol"
                   AuthnRequestsSigned="false" WantAssertionsSigned="true">
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <AssertionConsumerService
      Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
      Location="${callbackUrl}"
      index="0"
      isDefault="true" />
  </SPSSODescriptor>
</EntityDescriptor>`;

    res.setHeader('Content-Type', 'application/xml');
    return res.status(200).send(xml);
  }

  /**
   * ✅ Initiate SSO (redirect to IdP)
   * GET /api/auth/saml/login
   */
  @Public()
  @Get('saml/login')
  @UseGuards(SamlAuthGuard)
  login() {
    // Guard redirects to IdP
    return;
  }

  /**
   * ✅ ACS callback endpoint (IdP POSTs here)
   * POST /api/auth/saml/callback
   */
  @Public()
  @Post('saml/callback')
  @UseGuards(SamlAuthGuard)
  async callback(@Req() req: any, @Res() res: any) {
    const samlUser = req?.user;
    if (!samlUser?.email) {
      throw new UnauthorizedException('SAML login failed: missing email');
    }

    const email = String(samlUser.email).toLowerCase().trim();

    const dbUser = await this.users.upsertFromSSO({
      email,
      name: samlUser.name || email.split('@')[0],
      avatar: (samlUser.name || email)[0]?.toUpperCase() || 'U',
    });

    const token = this.jwt.sign({
      sub: email,
      email,
      role: dbUser.role,
      name: dbUser.name,
    });

    const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
    return res.redirect(`${frontend}/?token=${encodeURIComponent(token)}`);
  }
}
