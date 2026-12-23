/**
 * Spending limits. Before each call the most it could cost is set aside, and afterwards
 * that is replaced by what it did cost. Setting aside happens in one step in the database,
 * so a hundred calls at once can't go over the limit together.
 */

import { db } from '../db/client';
import { AIError } from './types';

export interface SetAside {
  keys: string[];
  micros: number;
}

interface Limit {
  key: string;
  micros: number;
  message: string;
}

const DEFAULTS = {
  AI_MONTHLY_BUDGET_USD: 5,
  AI_DAILY_BUDGET_USD: 0.5,
  AI_USER_DAILY_BUDGET_USD: 0.1,
};

/** A limit in millionths of a dollar. Something that isn't a number counts as not set. */
export function budgetOf(name: keyof typeof DEFAULTS): number {
  const text = process.env[name]?.trim();
  const amount = text ? Number(text) : NaN;
  return Math.round((Number.isFinite(amount) && amount >= 0 ? amount : DEFAULTS[name]) * 1_000_000);
}

/** The month, the day, and the day of one person, in the order they are always locked in */
export function spendKeys(userId: string | null, now = new Date()): string[] {
  const day = now.toISOString().slice(0, 10);
  return [day.slice(0, 7), day, ...(userId ? [`${day}/${userId}`] : [])];
}

function limitsFor(userId: string | null): Limit[] {
  const [month, day, person] = spendKeys(userId);
  return [
    { key: month!, micros: budgetOf('AI_MONTHLY_BUDGET_USD'), message: 'This month’s AI budget is used up.' },
    { key: day!, micros: budgetOf('AI_DAILY_BUDGET_USD'), message: 'Today’s AI budget is used up. It starts again at midnight UTC.' },
    ...(person
      ? [{ key: person, micros: budgetOf('AI_USER_DAILY_BUDGET_USD'), message: 'You’ve used up your share of AI for today. It starts again at midnight UTC.' }]
      : []),
  ];
}

/** Throws an AIError if a limit would be passed, and then nothing is set aside. */
export async function setAside(micros: number, userId: string | null): Promise<SetAside> {
  const limits = limitsFor(userId);
  await db.$transaction(async (tx) => {
    for (const limit of limits) {
      const changed =
        micros > limit.micros
          ? 0
          : await tx.$executeRaw`
              INSERT INTO ai_spend (key, micros, "updatedAt") VALUES (${limit.key}, ${micros}, now())
              ON CONFLICT (key) DO UPDATE SET micros = ai_spend.micros + ${micros}, "updatedAt" = now()
              WHERE ai_spend.micros + ${micros} <= ${limit.micros}`;
      // Throwing undoes the ones before it
      if (!changed) throw new AIError('budget', limit.message);
    }
  });
  return { keys: limits.map((limit) => limit.key), micros };
}

/** Replaces what was set aside with what it cost. */
export async function settle({ keys, micros }: SetAside, cost: number): Promise<void> {
  const difference = cost - micros;
  if (difference === 0) return;
  // One at a time and in order, like setAside(), so that two calls never wait for each other
  for (const key of keys) {
    await db.$executeRaw`UPDATE ai_spend SET micros = GREATEST(0, micros + ${difference}), "updatedAt" = now() WHERE key = ${key}`;
  }
}

/** How much of the tightest shared limit is gone, from 0 to 1 */
export async function shareSpent(): Promise<number> {
  const [month, day] = spendKeys(null);
  const rows = await db.aISpend.findMany({ where: { key: { in: [month!, day!] } } });
  const spent = (key: string) => rows.find((row) => row.key === key)?.micros ?? 0;
  const share = (key: string, limit: number) => (limit > 0 ? spent(key) / limit : 1);
  return Math.max(share(month!, budgetOf('AI_MONTHLY_BUDGET_USD')), share(day!, budgetOf('AI_DAILY_BUDGET_USD')));
}
