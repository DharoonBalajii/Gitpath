// Daily goal + last-7-days activity for the Home tab, and the "review mistakes" queue.
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db/client';
import { dayNumber } from '@/lib/progress/rules';

export const DAILY_GOAL_XP = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ActivityEvent {
  at: Date;
  xp: number;
  lesson: boolean;
}

export interface DayActivity {
  /** YYYY-MM-DD in the user's timezone. */
  date: string;
  xp: number;
  lessons: number;
  /** Any lesson or quiz answer that day — what keeps a streak alive. */
  active: boolean;
}

/** Buckets events into the user's last [days] calendar days, oldest first (today last). */
export function summariseDays(events: ActivityEvent[], now: Date, tzOffset: number, days = 7): DayActivity[] {
  const today = dayNumber(now, tzOffset);
  const out = Array.from({ length: days }, (_, i) => {
    const day = today - (days - 1 - i);
    return { date: new Date(day * DAY_MS).toISOString().slice(0, 10), xp: 0, lessons: 0, active: false };
  });
  for (const e of events) {
    const i = dayNumber(e.at, tzOffset) - (today - (days - 1));
    const d = out[i];
    if (!d) continue;
    d.xp += e.xp;
    d.active = true;
    if (e.lesson) d.lessons += 1;
  }
  return out;
}

export async function recentActivity(userId: string, now: Date, tzOffset: number, days = 7) {
  // One extra day either side covers any timezone offset; summariseDays drops what's outside.
  const since = new Date(now.getTime() - (days + 1) * DAY_MS);
  const [lessons, attempts] = await Promise.all([
    db.userProgress.findMany({
      where: { userId, status: 'COMPLETED', completedAt: { gte: since } },
      select: { completedAt: true, xpEarned: true },
    }),
    db.quizAttempt.findMany({
      where: { userId, attemptedAt: { gte: since } },
      select: { attemptedAt: true, xpEarned: true },
    }),
  ]);
  const events: ActivityEvent[] = [
    ...lessons.map((l) => ({ at: l.completedAt!, xp: l.xpEarned, lesson: true })),
    ...attempts.map((a) => ({ at: a.attemptedAt, xp: a.xpEarned, lesson: false })),
  ];
  const week = summariseDays(events, now, tzOffset, days);
  const today = week[week.length - 1]!;
  return {
    week,
    today: { ...today, goalXp: DAILY_GOAL_XP, goalMet: today.xp >= DAILY_GOAL_XP },
  };
}

// ─── Review mistakes ─────────────────────────────────────────────────────────

/** Quizzes the user got wrong and hasn't answered correctly since. */
export function mistakesWhere(userId: string): Prisma.QuizWhereInput {
  return { attempts: { some: { userId, isCorrect: false }, none: { userId, isCorrect: true } } };
}

export function countMistakes(userId: string) {
  return db.quiz.count({ where: mistakesWhere(userId) });
}
