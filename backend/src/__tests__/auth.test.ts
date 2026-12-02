import crypto from 'crypto';
import {
  bearerToken,
  defaultDisplayName,
  signSessionToken,
  verifyGoogleIdToken,
  verifySessionToken,
} from '../auth';

const b64url = (value: Buffer | string) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

describe('Google ID token verification', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const CLIENT_ID = '12345-test.apps.googleusercontent.com';
  const NOW = 1_800_000_000_000;
  const NOW_SEC = Math.floor(NOW / 1000);

  function makeJwt(payloadOverrides: Record<string, unknown> = {}, headerOverrides: Record<string, unknown> = {}) {
    const header = { alg: 'RS256', kid: 'kid-1', typ: 'JWT', ...headerOverrides };
    const payload = {
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      sub: 'google-user-42',
      email: 'Alice@Example.com',
      email_verified: true,
      name: 'Alice Smith',
      given_name: 'Alice',
      picture: 'https://lh3.googleusercontent.com/a/avatar',
      exp: NOW_SEC + 3600,
      ...payloadOverrides,
    };
    const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
    const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput), privateKey);
    return `${signingInput}.${b64url(sig)}`;
  }

  const getPublicKey = async (kid: string) => (kid === 'kid-1' ? publicKey : null);

  it('accepts a validly signed Google ID token and normalizes fields', async () => {
    const token = makeJwt();
    const identity = await verifyGoogleIdToken(token, CLIENT_ID, { getPublicKey, nowMs: NOW });

    expect(identity).toEqual({
      googleId: 'google-user-42',
      email: 'alice@example.com',
      name: 'Alice Smith',
      givenName: 'Alice',
      avatarUrl: 'https://lh3.googleusercontent.com/a/avatar',
    });
  });

  it('rejects a token with a tampered payload', async () => {
    const [h, , s] = makeJwt().split('.');
    const tamperedPayload = b64url(
      JSON.stringify({
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        sub: 'attacker',
        email: 'evil@example.com',
        email_verified: true,
        exp: NOW_SEC + 3600,
      })
    );

    await expect(
      verifyGoogleIdToken(`${h}.${tamperedPayload}.${s}`, CLIENT_ID, { getPublicKey, nowMs: NOW })
    ).rejects.toThrow('Invalid Google sign-in signature');
  });

  it('rejects a token issued for a different client id', async () => {
    const token = makeJwt({ aud: 'other-app.apps.googleusercontent.com' });
    await expect(
      verifyGoogleIdToken(token, CLIENT_ID, { getPublicKey, nowMs: NOW })
    ).rejects.toThrow('different app');
  });

  it('rejects an expired token', async () => {
    const token = makeJwt({ exp: NOW_SEC - 120 });
    await expect(
      verifyGoogleIdToken(token, CLIENT_ID, { getPublicKey, nowMs: NOW })
    ).rejects.toThrow('expired');
  });

  it('rejects a token with an unverified email or wrong issuer', async () => {
    await expect(
      verifyGoogleIdToken(makeJwt({ email_verified: false }), CLIENT_ID, { getPublicKey, nowMs: NOW })
    ).rejects.toThrow('verified');

    await expect(
      verifyGoogleIdToken(makeJwt({ iss: 'https://evil.example.com' }), CLIENT_ID, { getPublicKey, nowMs: NOW })
    ).rejects.toThrow('issuer');
  });

  it('drops non-https avatar URLs', async () => {
    const token = makeJwt({ picture: 'javascript:alert(1)' });
    const identity = await verifyGoogleIdToken(token, CLIENT_ID, { getPublicKey, nowMs: NOW });
    expect(identity.avatarUrl).toBeNull();
  });
});

describe('Session tokens and display names', () => {
  const SECRET = 'test-secret-for-unit-tests';
  const NOW = 1_800_000_000_000;

  it('signs and verifies a session token, rejecting tampering and expiry', () => {
    const token = signSessionToken('user-123', NOW, SECRET);

    expect(verifySessionToken(token, NOW + 1000, SECRET)).toBe('user-123');
    expect(verifySessionToken(token, NOW + 1000, 'wrong-secret')).toBeNull();
    expect(verifySessionToken(`${token}x`, NOW + 1000, SECRET)).toBeNull();
    // Expired after 30 days
    expect(verifySessionToken(token, NOW + 31 * 24 * 60 * 60 * 1000, SECRET)).toBeNull();
  });

  it('extracts bearer tokens cleanly', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('Basic xyz')).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });

  it('builds a valid <= 20 character default display name', () => {
    expect(defaultDisplayName('Ryan Palermo', 'Ryan', 'ryan@example.com')).toBe('Ryan Palermo');
    expect(defaultDisplayName('Bartholomew Montgomery III', 'Bartholomew', 'bart@example.com')).toBe('Bartholomew');
    expect(defaultDisplayName(undefined, undefined, 'cardshark99@example.com')).toBe('cardshark99');
    expect(defaultDisplayName(undefined, undefined, undefined)).toBe('Player');
  });
});
