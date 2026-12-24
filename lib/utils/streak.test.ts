import { describe, expect, it } from 'vitest';
import { currentStreak, streakWithToday } from './streak';

const now = new Date('2026-12-23T08:00:00Z');
const at = (day: string) => new Date(`2026-12-${day}Z`);

describe('streaks', () => {
  it.each([
    ['a first day', 0, null, 1, 0],
    ['earlier today', 4, at('23T01:00:00'), 4, 4],
    ['earlier today, from before streaks were counted', 0, at('23T01:00:00'), 1, 0],
    ['late yesterday', 4, at('22T23:59:00'), 5, 4],
    ['early yesterday', 4, at('22T00:01:00'), 5, 4],
    ['the day before', 4, at('21T23:59:00'), 1, 0],
  ])('%s', (_, streak, lastActiveAt, withToday, shown) => {
    expect(streakWithToday({ streak, lastActiveAt }, now)).toBe(withToday);
    expect(currentStreak({ streak, lastActiveAt }, now)).toBe(shown);
  });
});
