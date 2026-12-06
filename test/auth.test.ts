import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  SESSION_TTL_MS,
  fromBase64Url,
  hashPassword,
  signSession,
  timingSafeEqual,
  toBase64Url,
  verifyPassword,
  verifySession,
} from '../src/auth';

const SECRET = 'test-secret-that-is-long-enough-0123456789';

describe('password hashing', () => {
  it('verifies the correct password and rejects a wrong one', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(await verifyPassword('correct horse battery staple', stored)).toBe(true);
    expect(await verifyPassword('wrong password', stored)).toBe(false);
  });

  it('uses a random salt, so equal passwords hash differently', async () => {
    const a = await hashPassword('same-password-value');
    const b = await hashPassword('same-password-value');
    expect(a).not.toBe(b);
  });

  it('stores the expected format and iteration count', async () => {
    const stored = await hashPassword('another-password-value');
    const [algo, iterations] = stored.split('$');
    expect(algo).toBe('pbkdf2_sha256');
    expect(Number(iterations)).toBe(PBKDF2_ITERATIONS);
  });

  it('rejects malformed or downgraded hash strings', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2_sha256$999999999$AAAA$AAAA')).toBe(false);
    expect(await verifyPassword('x', 'md5$1$AAAA$AAAA')).toBe(false);
  });
});

describe('session tokens', () => {
  it('round-trips a valid session', async () => {
    const token = await signSession('user-1', SECRET, 1_000_000);
    expect(await verifySession(token, SECRET, 1_000_000 + 1000)).toBe('user-1');
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await signSession('user-1', SECRET);
    expect(await verifySession(token, 'a-different-secret-value-xxxxxxxxxxxx')).toBeNull();
  });

  it('rejects a tampered user id', async () => {
    const token = await signSession('user-1', SECRET);
    const forged = token.replace('user-1', 'admin-2');
    expect(await verifySession(forged, SECRET)).toBeNull();
  });

  it('rejects an expired session', async () => {
    const issued = 1_000_000;
    const token = await signSession('user-1', SECRET, issued);
    expect(await verifySession(token, SECRET, issued + SESSION_TTL_MS)).toBeNull();
  });

  it('rejects garbage input without throwing', async () => {
    expect(await verifySession('', SECRET)).toBeNull();
    expect(await verifySession('no-dots-here', SECRET)).toBeNull();
  });
});

describe('helpers', () => {
  it('base64url round-trips arbitrary bytes', () => {
    const bytes = new Uint8Array([0, 255, 128, 1, 2, 3, 250]);
    expect(Array.from(fromBase64Url(toBase64Url(bytes)))).toEqual(Array.from(bytes));
  });

  it('timingSafeEqual compares by value and length', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true);
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(false);
  });
});
