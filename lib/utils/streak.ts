// Days in a row on which someone learned something. Days are counted in UTC.

const DAY_MS = 24 * 60 * 60 * 1000;

interface Activity {
  streak: number;
  lastActiveAt: Date | null;
}

const daysSince = (date: Date, now: Date) => Math.floor(now.getTime() / DAY_MS) - Math.floor(date.getTime() / DAY_MS);

/** The streak once something has been learned today */
export function streakWithToday({ streak, lastActiveAt }: Activity, now = new Date()): number {
  if (!lastActiveAt) return 1;
  const days = daysSince(lastActiveAt, now);
  if (days <= 0) return Math.max(1, streak);
  return days === 1 ? streak + 1 : 1;
}

/** The streak to show. What's saved is from the last time they were here, so it may be over by now. */
export function currentStreak({ streak, lastActiveAt }: Activity, now = new Date()): number {
  return lastActiveAt && daysSince(lastActiveAt, now) <= 1 ? streak : 0;
}
