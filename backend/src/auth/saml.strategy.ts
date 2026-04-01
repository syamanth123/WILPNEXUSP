import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { Strategy } from '@node-saml/passport-saml';
import * as fs from 'fs';

function extractAllCertsFromMetadata(xml: string): string[] {
  const certs: string[] = [];
  const re = /<ds:X509Certificate>([\s\S]*?)<\/ds:X509Certificate>/g;

  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const c = (m[1] || '').replace(/\s+/g, '').trim();
    if (c) certs.push(c);
  }

  // fallback if ds: prefix is not present
  if (certs.length === 0) {
    const re2 = /<X509Certificate>([\s\S]*?)<\/X509Certificate>/g;
    while ((m = re2.exec(xml)) !== null) {
      const c = (m[1] || '').replace(/\s+/g, '').trim();
      if (c) certs.push(c);
    }
  }

  return certs;
}

@Injectable()
export class SamlStrategy extends PassportStrategy(Strategy, 'saml') {
  constructor() {
    const entryPoint = process.env.SAML_ENTRY_POINT;
    const issuer = process.env.SAML_SP_ENTITY_ID;
    const callbackUrl = process.env.SAML_CALLBACK_URL;
    const metadataPath = process.env.SAML_IDP_METADATA_PATH || './saml/idp-metadata.xml';

    if (!entryPoint) throw new Error('Missing env: SAML_ENTRY_POINT');
    if (!issuer) throw new Error('Missing env: SAML_SP_ENTITY_ID');
    if (!callbackUrl) throw new Error('Missing env: SAML_CALLBACK_URL');

    if (!fs.existsSync(metadataPath)) {
      throw new Error(`SAML metadata not found at ${metadataPath}`);
    }

    const xml = fs.readFileSync(metadataPath, 'utf-8');
    const certs = extractAllCertsFromMetadata(xml);

    if (certs.length === 0) {
      throw new Error(
        `No X509Certificate found inside metadata file: ${metadataPath}. Make sure you pasted the FULL XML from the IdP metadata URL.`,
      );
    }

    // ✅ node-saml expects idpCert (not cert) in this package version
    const options = {
      entryPoint,
      issuer,
      callbackUrl,
      idpCert: certs, // can be array; safest
    } as any;

    super(options, (profile: any, done: (err: any, user?: any) => void) => {
      return done(null, profile);
    });
  }

  async validate(profile: any) {
    const email =
      profile?.mail ||
      profile?.email ||
      profile?.['urn:oid:0.9.2342.19200300.100.1.3'] ||
      profile?.nameID;

    const name =
      profile?.displayName ||
      profile?.cn ||
      profile?.['urn:oid:2.5.4.3'] ||
      (email ? String(email).split('@')[0] : 'User');

    if (!email) throw new Error('SAML profile missing email/mail attribute');

    return {
      email: String(email).toLowerCase().trim(),
      name: String(name),
      role: 'student',
    };
  }
}
