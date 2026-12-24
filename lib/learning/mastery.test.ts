import { describe, expect, it } from 'vitest';
import { levelFor, nextReview, scoreAfter, scoreOf } from './mastery';

const after = (answers: string, isReview = false) => [...answers].reduce((score, a) => scoreAfter(score, a === 'r', isReview), scoreOf(null));

describe('how well someone knows an idea', () => {
  it('goes up with right answers and down with wrong ones', () => {
    expect(after('r')).toBeGreaterThan(scoreOf(null));
    expect(after('w')).toBeLessThan(scoreOf(null));
    expect(after('rrw')).toBeLessThan(after('rr'));
    expect(after('rrw')).toBeGreaterThan(after('w'));
  });

  it('takes more than one lucky guess to count as practised', () => {
    expect(levelFor(after('r'))).toBe(1);
    expect(levelFor(after('rr'))).toBe(2);
    expect(levelFor(after('wrr'))).toBe(2);
  });

  it('can’t be mastered in one sitting', () => {
    expect(levelFor(after('r'.repeat(50)))).toBe(2);
    expect(levelFor(scoreAfter(after('rrr'), true, true))).toBe(3);
  });

  it('isn’t lost by getting a new question right', () => {
    const mastered = scoreAfter(after('rrr'), true, true);
    expect(scoreAfter(mastered, true, false)).toBeGreaterThanOrEqual(mastered);
  });

  it('starts from the level in rows without a score', () => {
    for (const level of [1, 2, 3]) expect(levelFor(scoreOf({ level, score: 0 }))).toBe(level);
  });
});

describe('when to ask again', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const daysFrom = (date: Date) => (date.getTime() - now.getTime()) / 86_400_000;

  it('waits longer each time it was right', () => {
    let review = nextReview(null, true, now);
    const waits = [daysFrom(review.dueAt)];
    for (let i = 0; i < 4; i++) {
      const due = review.dueAt;
      review = nextReview(review, true, due);
      waits.push((review.dueAt.getTime() - due.getTime()) / 86_400_000);
    }
    expect(waits).toEqual([3, 7, 21, 60, 60]);
  });

  it('starts over after a wrong answer', () => {
    const review = nextReview({ box: 3, dueAt: now }, false, now);
    expect(review.box).toBe(0);
    expect(daysFrom(review.dueAt)).toBe(1);
  });

  it('doesn’t move on when it’s answered again too early', () => {
    const early = { box: 1, dueAt: new Date(now.getTime() + 1000) };
    expect(nextReview(early, true, now)).toBe(early);
  });
});
