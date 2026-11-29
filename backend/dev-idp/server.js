// FMK SSO (DEMO) - Identity Provider OpenID Connect lokal untuk pengujian & demo video UTS.
// Mensimulasikan IdP eksternal (seperti Google). JANGAN dipakai di produksi:
// halaman login dev-interactions menerima email apa pun.
//
// Jalankan: npm run dev-idp   ->  http://localhost:4000/.well-known/openid-configuration
import 'dotenv/config';
import Provider from 'oidc-provider';
import { createHash, randomBytes } from 'node:crypto';

const ISSUER = process.env.OIDC_FMKSSO_ISSUER || 'http://localhost:4000';
const APP_URL = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
const PORT = new URL(ISSUER).port || 4000;

if (!process.env.OIDC_FMKSSO_CLIENT_SECRET) {
  console.error('OIDC_FMKSSO_CLIENT_SECRET belum ada di backend/.env. Jalankan "npm run setup".');
  process.exit(1);
}

const provider = new Provider(ISSUER, {
  clients: [{
    client_id: process.env.OIDC_FMKSSO_CLIENT_ID || 'fmk-web',
    client_secret: process.env.OIDC_FMKSSO_CLIENT_SECRET,
    redirect_uris: [`${APP_URL}/api/auth/oidc/fmksso/callback`],
    grant_types: ['authorization_code'],
    response_types: ['code'],
    token_endpoint_auth_method: 'client_secret_basic',
  }],
  pkce: { required: () => true }, // wajib PKCE
  claims: { openid: ['sub'], email: ['email', 'email_verified'], profile: ['name'] },
  scopes: ['openid', 'email', 'profile'],
  features: { devInteractions: { enabled: true } },
  cookies: { keys: [randomBytes(32).toString('hex')] },
  ttl: { AccessToken: 600, AuthorizationCode: 60, IdToken: 600, Interaction: 600, Session: 3600, Grant: 3600 },
  async findAccount(_ctx, id) {
    const email = id.includes('@') ? id.toLowerCase() : `${id.toLowerCase()}@sso.fmk.test`;
    return {
      accountId: id,
      async claims() {
        return {
          sub: createHash('sha256').update(email).digest('hex').slice(0, 32),
          email,
          email_verified: true,
          name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        };
      },
    };
  },
});

provider.listen(PORT, () => {
  console.log(`FMK SSO (demo IdP) berjalan di ${ISSUER}`);
  console.log(`Redirect URI terdaftar: ${APP_URL}/api/auth/oidc/fmksso/callback`);
});
