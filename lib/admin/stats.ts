// The numbers on the admin dashboard. Totals, and names and addresses of accounts, but no
// tokens, passwords or code.

import { budgetOf, spendKeys } from '@/lib/ai/budget';
import { aiProvider } from '@/lib/ai';
import type { AITask } from '@/lib/ai/types';
import { db } from '@/lib/db/client';

const DAY_MS = 24 * 60 * 60 * 1000;
const LISTED = 10;

const TASK_NAMES: Record<AITask, string> = {
  outline: 'Planning courses',
  'architecture-lesson': 'Lessons about files',
  'logic-lesson': 'Lessons about functions',
  'fix-example': 'Repairing examples',
  'check-quiz': 'Checking quizzes',
  tutor: 'Tutor',
  feedback: 'Reading explanations',
};
const WRITING: readonly string[] = ['architecture-lesson', 'logic-lesson'] satisfies AITask[];
const LESSON_WORK: readonly string[] = [...WRITING, 'fix-example', 'check-quiz'];

export type AdminStats = Awaited<ReturnType<typeof readStats>>;

export async function readStats(now = new Date()) {
  const lastWeek = { gte: new Date(now.getTime() - 7 * DAY_MS) };
  const lastMonth = { gte: new Date(now.getTime() - 30 * DAY_MS) };
  const real = { isFakeUser: false };
  const finished = { completedAt: { not: null } };
  // Code that someone pasted in is stored as a course too, but it isn't one anybody built
  const built = { repository: { source: 'GITHUB' as const } };

  const [
    totalUsers, newUsersThisWeek, newUsersThisMonth, usersWithCompletions, totalLessonCompletions,
    totalCourses, completedCourses, pastes, totalQuizAttempts, correctQuizAttempts, xp, recentUsers, topUsersByXp,
    completions, signups, ai,
  ] = await Promise.all([
    db.user.count({ where: real }),
    db.user.count({ where: { ...real, createdAt: lastWeek } }),
    db.user.count({ where: { ...real, createdAt: lastMonth } }),
    db.user.count({ where: { ...real, progress: { some: finished } } }),
    db.userProgress.count({ where: finished }),
    db.course.count({ where: built }),
    db.course.count({ where: { ...built, generationStatus: 'COMPLETED' } }),
    db.module.count({ where: { course: { repository: { source: 'SNIPPET' } } } }),
    db.quizAttempt.count(),
    db.quizAttempt.count({ where: { isCorrect: true } }),
    db.user.aggregate({ where: real, _sum: { xp: true }, _avg: { xp: true, level: true }, _max: { level: true } }),
    db.user.findMany({
      where: real,
      orderBy: { createdAt: 'desc' },
      take: LISTED,
      select: { id: true, name: true, email: true, createdAt: true, level: true, xp: true },
    }),
    db.user.findMany({
      where: real,
      orderBy: { xp: 'desc' },
      take: LISTED,
      select: { id: true, name: true, email: true, level: true, xp: true },
    }),
    db.userProgress.findMany({ where: { completedAt: { ...lastWeek, not: null } }, select: { completedAt: true } }),
    db.user.findMany({ where: { ...real, createdAt: lastMonth }, select: { createdAt: true } }),
    readAI(now, lastMonth),
  ]);

  return {
    totalUsers,
    newUsersThisWeek,
    newUsersThisMonth,
    usersWithCompletions,
    engagementRate: percent(usersWithCompletions, totalUsers),
    totalLessonCompletions,
    totalCourses,
    completedCourses,
    pastes,
    totalQuizAttempts,
    correctQuizAttempts,
    quizAccuracy: percent(correctQuizAttempts, totalQuizAttempts),
    totalXpAwarded: xp._sum.xp ?? 0,
    avgXpPerUser: Math.round(xp._avg.xp ?? 0),
    avgLevel: Number((xp._avg.level ?? 1).toFixed(1)),
    maxLevel: xp._max.level ?? 1,
    // As text, because this is passed on to the browser
    recentUsers: recentUsers.map((user) => ({ ...user, createdAt: user.createdAt.toISOString() })),
    topUsersByXp,
    ai,
    charts: {
      completionsByDate: countDays(completions.map((row) => row.completedAt!)),
      signupsByDate: countDays(signups.map((row) => row.createdAt)),
    },
    generatedAt: now.toISOString(),
  };
}

/** What AI costs, in dollars. The limits are checked against the same numbers. */
async function readAI(now: Date, lastMonth: { gte: Date }) {
  const [month, day] = spendKeys(null, now);
  const [spent, days, tasks, failed] = await Promise.all([
    db.aISpend.findMany({ where: { key: { in: [month!, day!] } } }),
    // One row for each day. Those of one person have a slash in them.
    db.aISpend.findMany({ where: { key: { gte: lastMonth.gte.toISOString().slice(0, 10) }, NOT: { key: { contains: '/' } } } }),
    db.aIUsage.groupBy({ by: ['task'], where: { createdAt: lastMonth }, _sum: { costMicros: true }, _count: true }),
    db.aIUsage.count({ where: { createdAt: lastMonth, outcome: { not: 'ok' } } }),
  ]);
  const dollars = (micros: number) => micros / 1_000_000;
  const spentIn = (key: string) => dollars(spent.find((row) => row.key === key)?.micros ?? 0);
  const total = (names: readonly string[], of: (row: (typeof tasks)[number]) => number) =>
    tasks.filter((row) => names.includes(row.task)).reduce((sum, row) => sum + of(row), 0);

  const lessons = total(WRITING, (row) => row._count);
  const provider = aiProvider();
  return {
    isConnected: provider !== null,
    /** Only the prices of Claude are known */
    hasPrices: (provider?.costOf({ input: 1000, cacheWrite: 0, cacheRead: 0, output: 1000 }) ?? 0) > 0,
    month: { spent: spentIn(month!), limit: dollars(budgetOf('AI_MONTHLY_BUDGET_USD')) },
    day: { spent: spentIn(day!), limit: dollars(budgetOf('AI_DAILY_BUDGET_USD')) },
    calls: tasks.reduce((sum, row) => sum + row._count, 0),
    failed,
    /** With the checks and repairs that go with it. Null if none was written. */
    perLesson: lessons ? dollars(total(LESSON_WORK, (row) => row._sum.costMicros ?? 0)) / lessons : null,
    tasks: tasks
      .map((row) => ({ name: TASK_NAMES[row.task as AITask] ?? row.task, calls: row._count, cost: dollars(row._sum.costMicros ?? 0) }))
      .sort((a, b) => b.cost - a.cost),
    // A month's row is "2026-01", which sorts before all of its days
    costByDate: Object.fromEntries(days.filter((row) => row.key.length === 10).map((row) => [row.key, dollars(row.micros)])),
  };
}

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** How many of them are on each day, such as { "2026-01-31": 4 } */
function countDays(dates: Date[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const date of dates) {
    const day = date.toISOString().slice(0, 10);
    counts[day] = (counts[day] ?? 0) + 1;
  }
  return counts;
}
