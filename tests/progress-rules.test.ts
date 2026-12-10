import { describe, it, expect } from 'vitest';
import {
  dayNumber, parseTzOffset, nextStreak, displayStreak, resolveCorrectOption, parseOptions, gradeAnswer,
  badgeEarned, lessonStates, progressPct, importStep,
} from '@/lib/progress/rules';

const d = (s: string) => new Date(s);

describe('dayNumber / parseTzOffset', () => {
  it('shifts the calendar day by the timezone offset', () => {
    const t = d('2026-03-01T20:00:00Z');
    expect(dayNumber(t, 330)).toBe(dayNumber(t) + 1); // 01:30 next day in IST
    expect(dayNumber(t, -300)).toBe(dayNumber(t)); // 15:00 same day in New York
  });
  it('accepts only whole minutes within ±14h', () => {
    expect(parseTzOffset('330')).toBe(330);
    expect(parseTzOffset('-480')).toBe(-480);
    expect(parseTzOffset('840')).toBe(840);
    expect(parseTzOffset('841')).toBe(0);
    expect(parseTzOffset('5.5')).toBe(0);
    expect(parseTzOffset('abc')).toBe(0);
    expect(parseTzOffset(null)).toBe(0);
    expect(parseTzOffset(undefined)).toBe(0);
  });
});

describe('nextStreak', () => {
  const now = d('2026-03-10T12:00:00Z');
  it('starts at 1 on first activity', () => expect(nextStreak(0, null, now)).toBe(1));
  it('keeps the streak on the same day', () => {
    expect(nextStreak(4, d('2026-03-10T01:00:00Z'), now)).toBe(4);
    expect(nextStreak(0, d('2026-03-10T01:00:00Z'), now)).toBe(1);
  });
  it('grows by one the next day', () => expect(nextStreak(4, d('2026-03-09T23:59:00Z'), now)).toBe(5));
  it('resets after a missed day', () => expect(nextStreak(9, d('2026-03-08T12:00:00Z'), now)).toBe(1));
  it('uses the user timezone for day boundaries', () => {
    // 18:00 UTC on the 9th is already the 10th in IST (23:30 is still the 9th).
    const last = d('2026-03-09T17:00:00Z'); // 22:30 IST on the 9th
    const later = d('2026-03-09T19:00:00Z'); // 00:30 IST on the 10th
    expect(nextStreak(2, last, later, 0)).toBe(2);
    expect(nextStreak(2, last, later, 330)).toBe(3);
  });
  it('treats a clock that went backwards as the same day', () =>
    expect(nextStreak(3, d('2026-03-11T00:00:00Z'), now)).toBe(3));
});

describe('displayStreak', () => {
  const now = d('2026-03-10T12:00:00Z');
  it('is 0 with no activity', () => expect(displayStreak(5, null, now)).toBe(0));
  it('shows the streak if active today or yesterday', () => {
    expect(displayStreak(5, d('2026-03-10T00:10:00Z'), now)).toBe(5);
    expect(displayStreak(5, d('2026-03-09T00:10:00Z'), now)).toBe(5);
  });
  it('shows 0 once a day was missed', () => expect(displayStreak(5, d('2026-03-08T23:00:00Z'), now)).toBe(0));
});

describe('quiz grading', () => {
  const opts = ['A) useState', 'B) useEffect', 'C) useMemo', 'D) useRef'];
  const plain = ['useState', 'useEffect', 'useMemo', 'useRef'];

  it('parseOptions drops non-strings and blanks', () => {
    expect(parseOptions(['a', '', 3, ' ', 'b'])).toEqual(['a', 'b']);
    expect(parseOptions(null)).toEqual([]);
    expect(parseOptions('a,b')).toEqual([]);
  });

  it('resolves the correct answer stored as text, letter or labelled text', () => {
    expect(resolveCorrectOption(opts, 'B) useEffect')).toBe(1);
    expect(resolveCorrectOption(opts, 'useEffect')).toBe(1);
    expect(resolveCorrectOption(opts, 'B')).toBe(1);
    expect(resolveCorrectOption(opts, '(b)')).toBe(1);
    expect(resolveCorrectOption(plain, 'C')).toBe(2);
    expect(resolveCorrectOption(plain, '  usememo. ')).toBe(2);
    expect(resolveCorrectOption(plain, 'Z')).toBe(-1);
    expect(resolveCorrectOption(plain, 'nothing')).toBe(-1);
  });

  it('does not treat a leading English article as a letter label', () => {
    const o = ['A way to share state', 'A hook for effects'];
    expect(resolveCorrectOption(o, 'A hook for effects')).toBe(1);
  });

  it('grades multiple choice whichever form the client sends', () => {
    for (const answer of ['B) useEffect', 'useEffect', 'B', ' useeffect ']) {
      expect(gradeAnswer(opts, 'B', answer)).toEqual({ isCorrect: true, correctAnswer: 'B) useEffect' });
    }
    expect(gradeAnswer(opts, 'B', 'A) useState').isCorrect).toBe(false);
    expect(gradeAnswer(opts, 'B', '').isCorrect).toBe(false);
  });

  it('returns the canonical option text so clients can highlight it', () => {
    expect(gradeAnswer(plain, 'D', 'useState')).toEqual({ isCorrect: false, correctAnswer: 'useRef' });
  });

  it('grades free text ignoring case, spacing and trailing ; or .', () => {
    expect(gradeAnswer(null, 'return a + b;', 'RETURN a+b').isCorrect).toBe(true);
    expect(gradeAnswer([], 'git rebase', 'git  rebase.').isCorrect).toBe(true);
    expect(gradeAnswer(null, 'git rebase', 'git merge').isCorrect).toBe(false);
  });

  it('falls back to free text when options cannot be matched', () => {
    expect(gradeAnswer(['x', 'y'], 'z', 'Z')).toEqual({ isCorrect: true, correctAnswer: 'z' });
  });
});

describe('badgeEarned', () => {
  const stats = { xp: 500, streak: 3, lessonsCompleted: 10, reposImported: 1 };
  it('uses the XP threshold', () => {
    expect(badgeEarned({ id: '1', xpThreshold: 500, condition: null }, stats)).toBe(true);
    expect(badgeEarned({ id: '1', xpThreshold: 501, condition: null }, stats)).toBe(false);
  });
  it('checks each condition type', () => {
    const b = (type: string, value: number) => ({ id: 'x', xpThreshold: null, condition: { type, value } });
    expect(badgeEarned(b('lessons', 10), stats)).toBe(true);
    expect(badgeEarned(b('lessons', 11), stats)).toBe(false);
    expect(badgeEarned(b('streak', 3), stats)).toBe(true);
    expect(badgeEarned(b('streak', 7), stats)).toBe(false);
    expect(badgeEarned(b('repos', 1), stats)).toBe(true);
    expect(badgeEarned(b('xp', 1000), stats)).toBe(false);
    expect(badgeEarned(b('unknown', 0), stats)).toBe(false);
  });
  it('ignores malformed conditions', () => {
    expect(badgeEarned({ id: 'x', xpThreshold: null, condition: { type: 'lessons', value: '3' } }, stats)).toBe(false);
    expect(badgeEarned({ id: 'x', xpThreshold: null, condition: null }, stats)).toBe(false);
  });
});

describe('course path helpers', () => {
  it('marks the first unfinished lesson as current', () => {
    const states = lessonStates([{ completed: true }, { completed: false }, { completed: true }, { completed: false }])
      .map((l) => l.state);
    expect(states).toEqual(['completed', 'current', 'completed', 'upcoming']);
  });
  it('has no current lesson once all are done', () => {
    expect(lessonStates([{ completed: true }]).map((l) => l.state)).toEqual(['completed']);
    expect(lessonStates([])).toEqual([]);
  });
  it('rounds progress to one decimal and handles empty courses', () => {
    expect(progressPct(1, 3)).toBe(33.3);
    expect(progressPct(2, 3)).toBe(66.7);
    expect(progressPct(3, 3)).toBe(100);
    expect(progressPct(0, 0)).toBe(0);
  });
});

describe('importStep', () => {
  const s = (cloneStatus: string, analysisStatus: string, courseStatus: string | null) =>
    importStep({ cloneStatus, analysisStatus, courseStatus });
  it('walks clone → analyze → generate → ready', () => {
    expect(s('CLONING', 'PENDING', null)).toEqual({ step: 'clone', failed: false });
    expect(s('CLONED', 'ANALYZING', null)).toEqual({ step: 'analyze', failed: false });
    expect(s('CLONED', 'ANALYZED', 'GENERATING')).toEqual({ step: 'generate', failed: false });
    expect(s('CLONED', 'ANALYZED', null)).toEqual({ step: 'generate', failed: false });
    expect(s('CLONED', 'ANALYZED', 'COMPLETED')).toEqual({ step: 'ready', failed: false });
    expect(s('CLONED', 'ANALYZED', 'PARTIAL')).toEqual({ step: 'ready', failed: false });
  });
  it('reports failure at the step that failed', () => {
    expect(s('FAILED', 'PENDING', null)).toEqual({ step: 'clone', failed: true });
    expect(s('CLONED', 'FAILED', null)).toEqual({ step: 'analyze', failed: true });
    expect(s('CLONED', 'ANALYZED', 'FAILED')).toEqual({ step: 'generate', failed: true });
  });
});

describe('summariseDays (home activity strip)', async () => {
  const { summariseDays } = await import('@/lib/mobile/activity');
  const now = new Date('2026-03-10T12:00:00Z');

  it('returns the last 7 days, oldest first, ending today', () => {
    const w = summariseDays([], now, 0);
    expect(w.map((d) => d.date)).toEqual([
      '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10',
    ]);
    expect(w.every((d) => !d.active && d.xp === 0)).toBe(true);
  });

  it('sums XP and lessons per day and marks zero-XP attempts as active', () => {
    const w = summariseDays([
      { at: new Date('2026-03-10T08:00:00Z'), xp: 40, lesson: true },
      { at: new Date('2026-03-10T09:00:00Z'), xp: 15, lesson: false },
      { at: new Date('2026-03-08T09:00:00Z'), xp: 0, lesson: false },
      { at: new Date('2026-02-20T09:00:00Z'), xp: 99, lesson: true }, // too old
    ], now, 0);
    expect(w[6]).toEqual({ date: '2026-03-10', xp: 55, lessons: 1, active: true });
    expect(w[4]).toEqual({ date: '2026-03-08', xp: 0, lessons: 0, active: true });
    expect(w.reduce((n, d) => n + d.xp, 0)).toBe(55);
  });

  it('buckets by the user timezone', () => {
    // 20:00 UTC on the 9th is 01:30 on the 10th in IST.
    const ev = [{ at: new Date('2026-03-09T20:00:00Z'), xp: 10, lesson: false }];
    expect(summariseDays(ev, now, 0)[5]!.xp).toBe(10);
    expect(summariseDays(ev, now, 330)[6]!.xp).toBe(10);
  });
});
