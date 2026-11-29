// OPENID CONNECT (login dengan Google / FMK SSO)
// Alur: Authorization Code + PKCE (S256), dengan parameter state (anti-CSRF) dan nonce (anti-replay).
// openid-client memvalidasi ID Token: tanda tangan (JWKS), iss, aud, exp, iat, nonce, dan at_hash.
// Data transaksi (state, nonce, code_verifier) disimpan di cookie terenkripsi AES-GCM berumur 10 menit.
import * as client from 'openid-client';
import { config, oidcProviders } from '../config.js';
import { encrypt, decrypt } from './crypto.js';
import { HttpError } from '../lib/http.js';

const cache = new Map();
const COOKIE = 'fmk_oidc';

export function listProviders() {
  return oidcProviders.map((p) => ({ id: p.id, label: p.label }));
}

function provider(id) {
  const p = oidcProviders.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Penyedia login tidak dikenal.');
  return p;
}

async function getConfig(p) {
  if (cache.has(p.id)) return cache.get(p.id);
  const opts = p.allowInsecure ? { execute: [client.allowInsecureRequests] } : undefined;
  const cfg = await client.discovery(new URL(p.issuer), p.clientId, p.clientSecret, undefined, opts);
  cache.set(p.id, cfg);
  return cfg;
}

const redirectUri = (id) => `${config.appUrl}/api/auth/oidc/${id}/callback`;

export async function startLogin(req, res, id) {
  const p = provider(id);
  const cfg = await getConfig(p);
  const codeVerifier = client.randomPKCECodeVerifier();
  const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
  const state = client.randomState();
  const nonce = client.randomNonce();
  const tx = { p: p.id, state, nonce, codeVerifier, remember: req.query.remember === '1', exp: Date.now() + 600000 };
  res.cookie(COOKIE, encrypt(JSON.stringify(tx), 'oidc-tx'), {
    httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/api/auth/oidc', maxAge: 600000,
  });
  return client.buildAuthorizationUrl(cfg, {
    redirect_uri: redirectUri(p.id),
    scope: 'openid email profile',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
    nonce,
    ...(p.issuer.includes('accounts.google.com') ? { prompt: 'select_account' } : {}),
  }).href;
}

export async function finishLogin(req, res, id) {
  const raw = req.cookies?.[COOKIE];
  res.clearCookie(COOKIE, { path: '/api/auth/oidc' });
  if (!raw) throw new HttpError(400, 'Transaksi login tidak ditemukan atau kedaluwarsa.');
  let tx;
  try {
    tx = JSON.parse(decrypt(raw, 'oidc-tx'));
  } catch {
    throw new HttpError(400, 'Transaksi login rusak.');
  }
  if (tx.p !== id || tx.exp < Date.now()) throw new HttpError(400, 'Transaksi login kedaluwarsa.');
  const p = provider(id);
  const cfg = await getConfig(p);
  const currentUrl = new URL(`${config.appUrl}${req.originalUrl}`);
  const tokens = await client.authorizationCodeGrant(cfg, currentUrl, {
    pkceCodeVerifier: tx.codeVerifier,
    expectedState: tx.state,
    expectedNonce: tx.nonce,
    idTokenExpected: true,
  });
  let claims = tokens.claims();
  if (!claims.email && tokens.access_token) {
    // Banyak IdP menaruh klaim profil di endpoint UserInfo. "sub" wajib sama dengan ID Token (dicek library).
    const info = await client.fetchUserInfo(cfg, tokens.access_token, claims.sub);
    claims = { ...info, ...claims, email: info.email, email_verified: info.email_verified, name: info.name };
  }
  return { claims, issuer: cfg.serverMetadata().issuer, remember: tx.remember };
}
