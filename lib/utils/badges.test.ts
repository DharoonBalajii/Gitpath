import { describe, expect, it } from 'vitest';
import { badgeGoal, badgeLines } from './badges';
import { ordinal } from './ordinal';

const badge = (slug: string, condition: unknown = null) => ({
  id: slug, slug, name: slug, description: '', condition,
});
const badges = [
  badge('level-5'),
  badge('ten-lessons', { type: 'lessons', value: 10 }),
  badge('first-lesson', { type: 'lessons', value: 1 }),
  badge('week-streak', { type: 'streak', value: 7 }),
];
const none = { lessons: 0, repos: 0, streak: 0, level: 1 };

describe('badgeGoal', () => {
  it('reads level badges from their slug', () => {
    expect(badgeGoal(badge('level-10'))).toEqual({ kind: 'level', target: 10 });
  });

  it('reads the rest from their condition', () => {
    expect(badgeGoal(badges[1]!)).toEqual({ kind: 'lessons', target: 10 });
  });

  it('gives up on a badge it cannot measure', () => {
    expect(badgeGoal(badge('odd', { type: 'karma', value: 3 }))).toBeNull();
    expect(badgeGoal(badge('odd', { type: 'lessons', value: 0 }))).toBeNull();
    expect(badgeGoal(badge('odd'))).toBeNull();
  });
});

describe('badgeLines', () => {
  const lessonsLine = (lessons: number, awarded: string[] = []) =>
    badgeLines(badges, { ...none, lessons }, new Set(awarded)).find((l) => l.kind === 'lessons')!;

  it('makes a line per kind and leaves out empty ones', () => {
    expect(badgeLines(badges, none, new Set()).map((l) => l.kind)).toEqual(['lessons', 'streak', 'level']);
  });

  it('orders badges by what they ask for', () => {
    expect(lessonsLine(0).stops.map((s) => s.target)).toEqual([1, 10]);
  });

  it('fills the stretch between two badges by how far along you are', () => {
    const [first, ten] = lessonsLine(4).stops;
    expect(first).toMatchObject({ unlocked: true, fill: 1 });
    expect(ten!.unlocked).toBe(false);
    expect(ten!.fill).toBeCloseTo(1 / 3);
  });

  it('starts empty', () => {
    expect(lessonsLine(0).stops.every((s) => !s.unlocked && s.fill === 0)).toBe(true);
    const level = badgeLines(badges, none, new Set()).find((l) => l.kind === 'level')!;
    expect(level.stops[0]!.fill).toBe(0);
  });

  it('keeps a badge that was awarded even if the number has dropped', () => {
    const streak = badgeLines(badges, none, new Set(['week-streak'])).find((l) => l.kind === 'streak')!;
    expect(streak.stops[0]).toMatchObject({ unlocked: true, fill: 1 });
  });
});

describe('ordinal', () => {
  it('handles the usual endings and the teens', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th',
    ]);
  });
});
