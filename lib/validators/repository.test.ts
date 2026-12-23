import { describe, expect, it } from 'vitest';
import { importRepositorySchema, readRepositoryName } from './repository';

describe('the address of a repository', () => {
  it.each([
    'https://github.com/ana/my.shop',
    'http://github.com/ana/my.shop/',
    'github.com/ana/my.shop',
    'www.github.com/ana/my.shop',
    'HTTPS://GitHub.com/ana/my.shop',
    'https://github.com/ana/my.shop.git',
    'https://github.com/ana/my.shop/tree/main/app',
    'https://github.com/ana/my.shop?tab=readme-ov-file#install',
    'git@github.com:ana/my.shop.git',
    'ssh://git@github.com/ana/my.shop.git',
    'ana/my.shop',
    '  ana/my.shop\n',
  ])('is understood as %j', (text) => {
    expect(readRepositoryName(text)).toBe('ana/my.shop');
  });

  it.each([
    '',
    'shop',
    'https://github.com/ana',
    'https://gitlab.com/ana/shop',
    'gitlab.com/ana/shop',
    'https://github.com.evil.example/ana/shop',
    'https://evil.example/github.com/ana/shop',
    'https://user@evil.example/ana/shop',
    'https://github.com/ana/..',
    'https://github.com/../ana',
    'github.com/ana/.git',
    'file:///etc/passwd',
    'ana/shop extra',
  ])('is not %j', (text) => {
    expect(readRepositoryName(text)).toBeNull();
  });

  it('comes with an example when it’s wrong', () => {
    const result = importRepositorySchema.safeParse({ url: 'https://gitlab.com/ana/shop' });
    expect(result.error?.errors[0]?.message).toContain('github.com/owner/repo');
    expect(importRepositorySchema.safeParse({ url: 'ana/shop' }).data).toEqual({ fullName: 'ana/shop' });
    expect(importRepositorySchema.safeParse({}).success).toBe(false);
  });
});
