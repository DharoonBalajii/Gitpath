// Pure progress rules — no database access, so they are unit-tested directly
// (see tests/progress-rules.test.ts). The DB side lives in ./engine.ts.

export { levelFromXp, xpToReachLevel, xpNeededForLevel, xpProgressInLevel } from '@/lib/utils/xp';

export const VIBE = { lesson: 50, quizCorrect: 15, quizWrong: 5 } as const;
export const MAX_CONCEPT_LEVEL = 3;

// ─── Streaks ──────────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar day number in the user's timezone (offset = minutes east of UTC, e.g. IST = 330). */
export function dayNumber(date: Date, tzOffsetMinutes = 0): number {
  return Math.floor((date.getTime() + tzOffsetMinutes * 60_000) / DAY_MS);
}

/** Parse an `X-Timezone-Offset` header (minutes east of UTC). Anything invalid → UTC. */
export function parseTzOffset(value: string | null | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= -840 && n <= 840 ? n : 0;
}

/**
 * Streak after learning activity at `now`.
 * Same day → unchanged (at least 1) · next day → +1 · gap of 2+ days or first ever → 1.
 */
export function nextStreak(current: number, lastActiveAt: Date | null, now: Date, tzOffsetMinutes = 0): number {
  if (!lastActiveAt) return 1;
  const gap = dayNumber(now, tzOffsetMinutes) - dayNumber(lastActiveAt, tzOffsetMinutes);
  if (gap <= 0) return Math.max(1, current);
  if (gap === 1) return Math.max(1, current) + 1;
  return 1;
}

/** Streak to *display*: a streak whose last activity was before yesterday is already broken. */
export function displayStreak(current: number, lastActiveAt: Date | null, now: Date, tzOffsetMinutes = 0): number {
  if (!lastActiveAt) return 0;
  const gap = dayNumber(now, tzOffsetMinutes) - dayNumber(lastActiveAt, tzOffsetMinutes);
  return gap <= 1 ? current : 0;
}

// ─── Quiz answers ─────────────────────────────────────────────────────────────

// Only "B)", "B.", "B:" or "(B)" count as a letter label, not the word "A" in "A way to ...".
const LETTER_PREFIX = /^\s*\(?[A-Ha-h][).:]\s*/;

function normalise(s: string): string {
  return s.trim().replace(/\s+/g, ' ').replace(/[;.]+$/, '').toLowerCase();
}

function stripLetter(s: string): string {
  return s.replace(LETTER_PREFIX, '');
}

/**
 * Resolve the stored correct answer to one of the options. The AI sometimes stores the full
 * option text, sometimes just the letter ("B"), sometimes "B) text".
 */
export function resolveCorrectOption(options: string[], correctAnswer: string): number {
  const ans = correctAnswer.trim();
  const exact = options.findIndex((o) => normalise(o) === normalise(ans));
  if (exact >= 0) return exact;
  const bareAns = normalise(stripLetter(ans));
  const bare = options.findIndex((o) => normalise(stripLetter(o)) === bareAns);
  if (bare >= 0) return bare;
  const letter = /^\(?([A-Za-z])\)?[.)]?$/.exec(ans)?.[1];
  if (letter) {
    const i = letter.toUpperCase().charCodeAt(0) - 65;
    if (i >= 0 && i < options.length) return i;
  }
  return -1;
}

export function parseOptions(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((o): o is string => typeof o === 'string' && o.trim().length > 0) : [];
}

/** Grade an answer. Returns the canonical correct answer so clients can highlight it. */
export function gradeAnswer(
  rawOptions: unknown,
  correctAnswer: string,
  answer: string,
): { isCorrect: boolean; correctAnswer: string } {
  const options = parseOptions(rawOptions);
  if (options.length >= 2) {
    const idx = resolveCorrectOption(options, correctAnswer);
    if (idx >= 0) {
      const chosen = resolveCorrectOption(options, answer);
      return { isCorrect: chosen === idx, correctAnswer: options[idx]! };
    }
  }
  // Free text / code completion: compare ignoring case, spacing and a trailing ; or .
  const strip = (s: string) => normalise(s).replace(/\s/g, '');
  return { isCorrect: strip(answer) === strip(correctAnswer), correctAnswer: correctAnswer.trim() };
}

// ─── Badges ───────────────────────────────────────────────────────────────────

export interface BadgeRule {
  id: string;
  xpThreshold: number | null;
  condition: unknown;
}

export interface BadgeStats {
  xp: number;
  streak: number;
  lessonsCompleted: number;
  reposImported: number;
}

export function badgeEarned(badge: BadgeRule, stats: BadgeStats): boolean {
  if (badge.xpThreshold != null && stats.xp >= badge.xpThreshold) return true;
  const c = badge.condition as { type?: string; value?: number } | null;
  if (!c || typeof c.value !== 'number') return false;
  switch (c.type) {
    case 'lessons': return stats.lessonsCompleted >= c.value;
    case 'streak': return stats.streak >= c.value;
    case 'repos': return stats.reposImported >= c.value;
    case 'xp': return stats.xp >= c.value;
    default: return false;
  }
}

// ─── Course path ──────────────────────────────────────────────────────────────

export type LessonState = 'completed' | 'current' | 'upcoming';

/** Marks each lesson completed / current (first unfinished, in order) / upcoming. */
export function lessonStates<T extends { completed: boolean }>(lessonsInOrder: T[]): (T & { state: LessonState })[] {
  let foundCurrent = false;
  return lessonsInOrder.map((l) => {
    if (l.completed) return { ...l, state: 'completed' as const };
    if (!foundCurrent) {
      foundCurrent = true;
      return { ...l, state: 'current' as const };
    }
    return { ...l, state: 'upcoming' as const };
  });
}

export function progressPct(completed: number, total: number): number {
  return total > 0 ? Math.round((completed / total) * 1000) / 10 : 0;
}

// ─── Import pipeline ──────────────────────────────────────────────────────────

export type ImportStep = 'clone' | 'analyze' | 'generate' | 'ready';

export function importStep(r: { cloneStatus: string; analysisStatus: string; courseStatus: string | null }): {
  step: ImportStep;
  failed: boolean;
} {
  const failed = r.cloneStatus === 'FAILED' || r.analysisStatus === 'FAILED' || r.courseStatus === 'FAILED';
  const step: ImportStep =
    r.cloneStatus !== 'CLONED' ? 'clone'
    : r.analysisStatus !== 'ANALYZED' ? 'analyze'
    : r.courseStatus === 'COMPLETED' || r.courseStatus === 'PARTIAL' ? 'ready'
    : 'generate';
  return { step, failed };
}
