import { describe, it, expect, beforeEach, vi } from 'vitest';

async function load(key?: string) {
  vi.resetModules();
  if (key) process.env.ENCRYPTION_KEY = key;
  else delete process.env.ENCRYPTION_KEY;
  return import('@/lib/crypto/encryption');
}

describe('encryption', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));

  it('round-trips and uses a fresh IV each time', async () => {
    const { encrypt, decrypt, isEncrypted } = await load('test-key');
    const a = encrypt('gho_secret_token')!;
    const b = encrypt('gho_secret_token')!;
    expect(isEncrypted(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain('gho_secret_token');
    expect(decrypt(a)).toBe('gho_secret_token');
    expect(decrypt(b)).toBe('gho_secret_token');
  });

  it('passes null and legacy plaintext through', async () => {
    const { encrypt, decrypt } = await load('test-key');
    expect(encrypt(null)).toBeNull();
    expect(decrypt(undefined)).toBeNull();
    expect(decrypt('plain-legacy')).toBe('plain-legacy');
  });

  it('rejects tampered ciphertext', async () => {
    const { encrypt, decrypt } = await load('test-key');
    const c = encrypt('hello')!;
    const raw = Buffer.from(c.slice(7), 'base64');
    raw[raw.length - 1]! ^= 1;
    expect(() => decrypt('enc:v1:' + raw.toString('base64'))).toThrow();
  });

  it('cannot be decrypted with a different key', async () => {
    const c = (await load('key-one')).encrypt('hello')!;
    const { decrypt } = await load('key-two');
    expect(() => decrypt(c)).toThrow();
  });

  it('stores plaintext when no key is configured', async () => {
    const { encrypt, isEncrypted } = await load();
    expect(encrypt('x')).toBe('x');
    expect(isEncrypted('x')).toBe(false);
  });
});
