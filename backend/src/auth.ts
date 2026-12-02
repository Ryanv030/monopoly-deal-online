import crypto from 'crypto';
import type { AuthUser } from '../../shared/types';
import { MAX_NAME_LENGTH } from './abuse';

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const CLOCK_SKEW_SECONDS = 60;

export interface GoogleIdentity {
  googleId: string;
  email: string;
  name?: string;
  givenName?: string;
  avatarUrl: string | null;
}

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  kty?: string;
  use?: string;
  alg?: string;
}

interface JwksCache {
  keys: Map<string, crypto.KeyObject>;
  expiresAt: number;
}

let jwksCache: JwksCache | null = null;
let warnedAboutSecret = false;

export function googleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return id ? id : null;
}

function sessionSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === 'production' && !warnedAboutSecret) {
    warnedAboutSecret = true;
    console.warn('AUTH_SECRET is not set; set AUTH_SECRET in production to sign login sessions.');
  }
  const fallback = `${process.env.GOOGLE_CLIENT_ID ?? ''}:${process.env.DATABASE_URL ?? 'dev-monopoly-deal'}`;
  return crypto.createHash('sha256').update(fallback).digest('hex');
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function base64UrlEncode(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function parseJsonObject(buf: Buffer): Record<string, unknown> {
  const parsed: unknown = JSON.parse(buf.toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid token payload');
  }
  return parsed as Record<string, unknown>;
}

function maxAgeSeconds(cacheControl: string | null): number {
  const match = cacheControl?.match(/max-age=(\d+)/i);
  const seconds = match ? Number(match[1]) : 300;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86400) : 300;
}

async function fetchGoogleKeys(): Promise<Map<string, crypto.KeyObject>> {
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Could not reach Google to verify sign-in');
  }
  const body = (await res.json()) as { keys?: GoogleJwk[] };
  const keys = new Map<string, crypto.KeyObject>();
  for (const jwk of body.keys ?? []) {
    if (jwk.kid && jwk.kty === 'RSA') {
      keys.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }));
    }
  }
  jwksCache = {
    keys,
    expiresAt: Date.now() + maxAgeSeconds(res.headers.get('cache-control')) * 1000,
  };
  return keys;
}

async function getGooglePublicKey(kid: string): Promise<crypto.KeyObject | null> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) {
    const cached = jwksCache.keys.get(kid);
    if (cached) return cached;
  }
  // Refresh on cache expiry or key rotation miss
  const fresh = await fetchGoogleKeys();
  return fresh.get(kid) ?? null;
}

function cleanAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : null;
  } catch {
    return null;
  }
}

export interface VerifyGoogleOptions {
  /** Override public key lookup in tests so verification runs offline. */
  getPublicKey?: (kid: string) => Promise<crypto.KeyObject | null>;
  nowMs?: number;
}

/**
 * Cryptographically verifies a Google Identity Services ID token (RS256)
 * against Google's published JWKS and validates issuer, audience, expiry and
 * verified email claims.
 */
export async function verifyGoogleIdToken(
  credential: string,
  expectedClientId: string,
  options: VerifyGoogleOptions = {}
): Promise<GoogleIdentity> {
  if (typeof credential !== 'string' || !credential.trim()) {
    throw new Error('Missing Google sign-in token');
  }

  const parts = credential.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Google sign-in token');
  }
  const [headerPart, payloadPart, sigPart] = parts;

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = parseJsonObject(base64UrlDecode(headerPart));
    payload = parseJsonObject(base64UrlDecode(payloadPart));
  } catch {
    throw new Error('Invalid Google sign-in token');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported Google sign-in token');
  }

  const keyLookup = options.getPublicKey ?? getGooglePublicKey;
  const publicKey = await keyLookup(header.kid);
  if (!publicKey) {
    throw new Error('Could not verify Google sign-in key');
  }

  const signature = base64UrlDecode(sigPart);
  const validSig = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerPart}.${payloadPart}`),
    publicKey,
    signature
  );
  if (!validSig) {
    throw new Error('Invalid Google sign-in signature');
  }

  const nowSeconds = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (typeof payload.iss !== 'string' || !GOOGLE_ISSUERS.has(payload.iss)) {
    throw new Error('Invalid Google token issuer');
  }
  if (payload.aud !== expectedClientId) {
    throw new Error('Google sign-in token was issued for a different app');
  }
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS <= nowSeconds) {
    throw new Error('Google sign-in token has expired');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Missing Google account identifier');
  }
  if (typeof payload.email !== 'string' || !payload.email || payload.email_verified !== true) {
    throw new Error('Google account email must be verified');
  }

  return {
    googleId: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name : undefined,
    givenName: typeof payload.given_name === 'string' ? payload.given_name : undefined,
    avatarUrl: cleanAvatarUrl(payload.picture),
  };
}

/** Picks a tidy display name (<= 20 chars) for a brand-new Google user. */
export function defaultDisplayName(name?: string, givenName?: string, email?: string): string {
  const tidy = (s?: string) => (s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  const full = tidy(name);
  if (full && full.length <= MAX_NAME_LENGTH) return full;
  const given = tidy(givenName);
  if (given) return given.slice(0, MAX_NAME_LENGTH).trim();
  if (full) return full.slice(0, MAX_NAME_LENGTH).trim();
  const local = tidy(email?.split('@')[0]);
  if (local) return local.slice(0, MAX_NAME_LENGTH).trim();
  return 'Player';
}

/** Creates a signed stateless session token for a signed-in User id. */
export function signSessionToken(userId: string, nowMs = Date.now(), secret = sessionSecret()): string {
  const iat = Math.floor(nowMs / 1000);
  const payload = base64UrlEncode(JSON.stringify({ uid: userId, iat, exp: iat + SESSION_TTL_SECONDS }));
  const signingInput = `v1.${payload}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
  return `${signingInput}.${sig}`;
}

/** Verifies a signed session token and returns the User id, or null if invalid/expired. */
export function verifySessionToken(token: unknown, nowMs = Date.now(), secret = sessionSecret()): string | null {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const [, payloadPart, sigPart] = parts;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`v1.${payloadPart}`).digest()
  );
  const actualBuf = Buffer.from(sigPart);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = parseJsonObject(base64UrlDecode(payloadPart));
    if (typeof payload.uid !== 'string' || !payload.uid) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(nowMs / 1000)) return null;
    return payload.uid;
  } catch {
    return null;
  }
}

export function bearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function toAuthUser(row: {
  id: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  gamesPlayed: number;
  gamesWon: number;
}): AuthUser {
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    avatarUrl: row.avatarUrl,
    gamesPlayed: row.gamesPlayed,
    gamesWon: row.gamesWon,
  };
}
