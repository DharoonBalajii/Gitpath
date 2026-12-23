import { createHmac } from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_EMAILS, createAdminToken, verifyAdminToken } from './auth';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const [email] = ADMIN_EMAILS;

/** What someone could make who has only read the code */
function forge(secret: string): string {
  const payload = Buffer.from(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url');
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}

afterEach(() => vi.unstubAllEnvs());

describe('admin tokens', () => {
  it('are accepted when they were signed with the secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_JWT_SECRET', 'only we know this');
    expect(verifyAdminToken(createAdminToken(email!))).toEqual({ email });
    expect(verifyAdminToken(forge('something else'))).toBeNull();
  });

  it.each([undefined, '', '  ', 'dev-admin-secret-change-in-production', 'your-admin-jwt-secret-change-this-in-production'])(
    'can’t be forged online when the secret is %j',
    (secret) => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('ADMIN_JWT_SECRET', secret);
      expect(verifyAdminToken(forge(secret ?? 'dev-admin-secret-change-in-production'))).toBeNull();
      expect(verifyAdminToken(forge('dev-admin-secret-change-in-production'))).toBeNull();
      expect(() => createAdminToken(email!)).toThrow('ADMIN_JWT_SECRET');
    },
  );

  it('need no secret on your own computer', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_JWT_SECRET', '');
    expect(verifyAdminToken(createAdminToken(email!))).toEqual({ email });
  });
});
