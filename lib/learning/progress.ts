/**
 * Saves what people learn: how well they know each idea, when to ask them again, and their
 * XP, level and streak. Everything that earns XP goes through here.
 */

import type { Prisma } from '@prisma/client';
import { db } from '../db/client';
import { isPatternId, patternById, type PatternId } from '../logic/patterns/catalogue';
import { ensureConcepts } from '../lessons/concepts';
import { readableBy } from '../queries/repository-access';
import { streakWithToday } from '../utils/streak';
import { levelFromXp } from '../utils/xp';
import { levelFor, nextReview, scoreAfter, scoreOf } from './mastery';
import type { Level, LessonDone } from './types';

/** For a question that was right before and still is, days later */
const REVIEW_XP = 2;
const VIBE = { right: 15, wrong: 5, lesson: 50 };

export interface Answered {
  /** What was answered. Answering the same thing again earns nothing new. */
  key: string;
  quizId: string | null;
  /** What they picked or wrote */
  answer: string;
  right: boolean;
  /** Whether to ask it again some days later */
  comesBack: boolean;
  /** What it's worth the first time it's right */
  xp: number;
  pattern: PatternId | null;
  concepts: string[];
}

export interface Recorded {
  xp: number;
  idea: { id: PatternId; name: string; level: Level; was: Level } | null;
}

export async function recordAnswer(userId: string, answered: Answered): Promise<Recorded> {
  const { key, quizId, answer, right, comesBack, xp, pattern, concepts } = answered;
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const now = new Date();
    const review = await tx.reviewItem.findUnique({ where: { userId_key: { userId, key } } });
    const isFirstTime = !review?.rewardedAt;
    const isDue = comesBack ? !review?.dueAt || review.dueAt <= now : isFirstTime;
    // Right a minute after seeing the answer says nothing. Wrong still does.
    const counts = isDue || !right;

    const earned = right && isDue ? (isFirstTime ? xp : REVIEW_XP) : 0;
    const { box, dueAt } = nextReview(review?.dueAt ? { box: review.box, dueAt: review.dueAt } : null, right, now);
    const change = {
      box,
      dueAt: comesBack ? dueAt : null,
      lastAnsweredAt: now,
      ...(earned > 0 && isFirstTime && { rewardedAt: now }),
    };
    await tx.reviewItem.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, quizId, pattern, rights: right ? 1 : 0, wrongs: right ? 0 : 1, ...change },
      update: { ...change, [right ? 'rights' : 'wrongs']: { increment: 1 } },
    });
    if (quizId) await tx.quizAttempt.create({ data: { userId, quizId, answer, isCorrect: right, xpEarned: earned } });
    if (counts) await reward(tx, userId, earned, right ? VIBE.right : VIBE.wrong);

    const levels = counts ? await updateMastery(tx, userId, pattern ? [pattern] : concepts, right, review !== null) : null;
    const level = pattern && levels?.get(pattern);
    return { xp: earned, idea: level ? { id: pattern, name: patternById(pattern).name, ...level } : null };
  });
}

async function updateMastery(tx: Prisma.TransactionClient, userId: string, slugs: string[], right: boolean, isReview: boolean) {
  await ensureConcepts(tx, slugs.filter(isPatternId));
  const known = await tx.concept.findMany({ where: { slug: { in: slugs } }, select: { slug: true } });
  const before = await tx.conceptMastery.findMany({ where: { userId, conceptSlug: { in: slugs } } });
  const levels = new Map<string, { level: Level; was: Level }>();
  for (const { slug } of known) {
    const old = before.find((m) => m.conceptSlug === slug);
    const score = scoreAfter(scoreOf(old), right, isReview);
    const level = levelFor(score);
    const data = { score, level, lastSeenAt: new Date() };
    await tx.conceptMastery.upsert({
      where: { userId_conceptSlug: { userId, conceptSlug: slug } },
      create: { userId, conceptSlug: slug, ...data },
      update: data,
    });
    levels.set(slug, { level, was: (old?.level ?? 0) as Level });
  }
  return levels;
}

/** Null if there is no such lesson, or if they may not see it. Finishing it twice counts once. */
export async function completeLesson(userId: string, lessonId: string): Promise<LessonDone | null> {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId, module: { course: { repository: readableBy(userId) } } },
    select: { xpReward: true, conceptsCovered: true, patterns: true, moduleId: true },
  });
  if (!lesson) return null;

  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const where = { userId_lessonId: { userId, lessonId } };
    const earlier = await tx.userProgress.findUnique({ where });
    if (earlier?.status === 'COMPLETED') {
      const { level } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { level: true } });
      return { xp: 0, level, leveledUp: false };
    }

    // Counted already when they were answered
    const { _sum } = await tx.quizAttempt.aggregate({ where: { userId, quiz: { lessonId } }, _sum: { xpEarned: true } });
    const xp = lesson.xpReward + (_sum.xpEarned ?? 0);
    const data = { status: 'COMPLETED' as const, completedAt: new Date(), xpEarned: xp, moduleId: lesson.moduleId };
    await tx.userProgress.upsert({ where, create: { userId, lessonId, ...data }, update: data });

    // Whoever has finished the lesson has at least met what it's about
    await ensureConcepts(tx, lesson.patterns.filter(isPatternId));
    const met = await tx.concept.findMany({ where: { slug: { in: [...lesson.conceptsCovered, ...lesson.patterns] } }, select: { slug: true } });
    await tx.conceptMastery.createMany({
      data: met.map(({ slug }) => ({ userId, conceptSlug: slug, level: 1, score: scoreOf(null), lastSeenAt: new Date() })),
      skipDuplicates: true,
    });

    return { xp, ...(await reward(tx, userId, lesson.xpReward, VIBE.lesson)) };
  });
}

/** Everything one person does is saved in turn, so nothing can be earned twice by sending it twice at once. */
async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId} FOR UPDATE`;
}

async function reward(tx: Prisma.TransactionClient, userId: string, xp: number, vibe: number): Promise<{ level: number; leveledUp: boolean }> {
  const before = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { xp: true, level: true, streak: true, lastActiveAt: true },
  });
  const now = new Date();
  const level = levelFromXp(before.xp + xp);
  await tx.user.update({
    where: { id: userId },
    data: { xp: before.xp + xp, level, vibeScore: { increment: vibe }, streak: streakWithToday(before, now), lastActiveAt: now },
  });
  return { level, leveledUp: level > before.level };
}
