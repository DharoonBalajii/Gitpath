import { describe, it, expect, vi, afterEach } from 'vitest';
import { levelFromXp, xpToReachLevel, xpNeededForLevel, xpProgressInLevel, normaliseVibe } from '@/lib/utils/xp';
import { rateLimit } from '@/lib/utils/rate-limit';
import { bearerToken } from '@/lib/utils/bearer';
import { importRepositorySchema, paginationSchema } from '@/lib/validators/repository';

describe('xp', () => {
  it('matches the documented thresholds', () => {
    expect([1, 2, 3, 4, 5].map(xpToReachLevel)).toEqual([0, 100, 250, 450, 700]);
    expect(xpNeededForLevel(1)).toBe(100);
    expect(xpNeededForLevel(2)).toBe(150);
  });
  it('levelFromXp is the inverse of xpToReachLevel', () => {
    for (let level = 1; level <= 99; level++) {
      const at = xpToReachLevel(level);
      expect(levelFromXp(at)).toBe(level);
      if (at > 0) expect(levelFromXp(at - 1)).toBe(level - 1);
      // reaching level n plus the XP for that level lands exactly on n+1
      expect(xpToReachLevel(level) + xpNeededForLevel(level)).toBe(xpToReachLevel(level + 1));
    }
  });
  it('clamps between 1 and 100', () => {
    expect(levelFromXp(-50)).toBe(1);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(10_000_000)).toBe(100);
  });
  it('reports progress within the current level', () => {
    expect(xpProgressInLevel(175, 2)).toEqual({ current: 75, needed: 150, pct: 50 });
    expect(xpProgressInLevel(0, 1)).toEqual({ current: 0, needed: 100, pct: 0 });
  });
  it('normalises vibe to 0-100', () => {
    expect(normaliseVibe(0)).toBe(0);
    expect(normaliseVibe(2500)).toBe(50);
    expect(normaliseVibe(99999)).toBe(100);
  });
});

describe('rateLimit', () => {
  afterEach(() => vi.useRealTimers());
  it('allows up to the limit, then blocks until the window resets', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const key = `t-${Math.random()}`;
    expect(rateLimit(key, 2, 1000)).toMatchObject({ success: true, remaining: 1 });
    expect(rateLimit(key, 2, 1000)).toMatchObject({ success: true, remaining: 0 });
    expect(rateLimit(key, 2, 1000)).toMatchObject({ success: false, remaining: 0 });
    vi.setSystemTime(new Date('2026-01-01T00:00:01.001Z'));
    expect(rateLimit(key, 2, 1000)).toMatchObject({ success: true, remaining: 1 });
  });
  it('keeps keys separate', () => {
    const a = `a-${Math.random()}`, b = `b-${Math.random()}`;
    rateLimit(a, 1, 60_000);
    expect(rateLimit(a, 1, 60_000).success).toBe(false);
    expect(rateLimit(b, 1, 60_000).success).toBe(true);
  });
});

describe('bearerToken', () => {
  const tok = 'a'.repeat(64);
  it('extracts a plausible token', () => expect(bearerToken(`Bearer ${tok}`)).toBe(tok));
  it('rejects other schemes, missing and odd-length tokens', () => {
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken(`Basic ${tok}`)).toBeNull();
    expect(bearerToken(`bearer ${tok}`)).toBeNull();
    expect(bearerToken('Bearer short')).toBeNull();
    expect(bearerToken(`Bearer ${'a'.repeat(129)}`)).toBeNull();
  });
});

describe('validators', () => {
  it('accepts GitHub repository URLs only', () => {
    expect(importRepositorySchema.safeParse({ url: 'https://github.com/vercel/next.js' }).success).toBe(true);
    expect(importRepositorySchema.safeParse({ url: 'https://github.com/vercel/next.js/' }).success).toBe(true);
    expect(importRepositorySchema.safeParse({ url: 'https://gitlab.com/a/b' }).success).toBe(false);
    expect(importRepositorySchema.safeParse({ url: 'https://github.com/vercel' }).success).toBe(false);
    expect(importRepositorySchema.safeParse({ url: 'https://github.com/a/b/tree/main' }).success).toBe(false);
    expect(importRepositorySchema.safeParse({ url: 'not a url' }).success).toBe(false);
  });
  it('coerces and bounds pagination', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationSchema.parse({ page: '3', pageSize: '10' })).toEqual({ page: 3, pageSize: 10 });
    expect(paginationSchema.safeParse({ pageSize: '500' }).success).toBe(false);
    expect(paginationSchema.safeParse({ page: '0' }).success).toBe(false);
  });
});
