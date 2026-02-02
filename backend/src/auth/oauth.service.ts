import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

export type OAuthUserInfo = {
  email: string;
  name: string;
  picture?: string | null;
};

@Injectable()
export class OAuthService {
  getAuthorizationUrl(state: string) {
    const authUrl = process.env.OAUTH_AUTHORIZATION_URL!;
    const clientId = process.env.OAUTH_CLIENT_ID!;
    const redirectUri = process.env.OAUTH_REDIRECT_URI!;
    const scope = process.env.OAUTH_SCOPE || 'openid profile email';

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope,
      state,
    });

    return `${authUrl}?${params.toString()}`;
  }

  // create a random state (CSRF protection)
  createState() {
    return randomBytes(16).toString('hex');
  }

  async exchangeCodeForToken(code: string): Promise<string> {
    const tokenUrl = process.env.OAUTH_TOKEN_URL!;
    const clientId = process.env.OAUTH_CLIENT_ID!;
    const clientSecret = process.env.OAUTH_CLIENT_SECRET!;
    const redirectUri = process.env.OAUTH_REDIRECT_URI!;

    // standard OAuth2 token exchange form data
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    });

    const res = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Token exchange failed: ${res.status} ${txt}`);
    }

    const json: any = await res.json();
    // Most providers return access_token; some also return id_token
    return json.access_token;
  }

  async fetchUserInfo(accessToken: string): Promise<OAuthUserInfo> {
    const userInfoUrl = process.env.OAUTH_USERINFO_URL!;
    const res = await fetch(userInfoUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Userinfo failed: ${res.status} ${txt}`);
    }

    const json: any = await res.json();

    // Generic mapping (provider differences exist!)
    // - Google: email, name, picture
    // - Azure: may return preferred_username / name
    // - Okta: email / name
    const email =
      json.email ||
      json.preferred_username ||
      json.upn ||
      json.unique_name ||
      '';

    const name = json.name || json.given_name || json.displayName || email;

    return {
      email,
      name,
      picture: json.picture || json.avatar_url || null,
    };
  }
}
