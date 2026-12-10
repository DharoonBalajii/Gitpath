// Single source of truth for awarding progress: lesson completion, quiz answers,
// XP → level, streaks, concept mastery, course progress and badges.
// Every API route (web and mobile) goes through here so the rules can't drift apart.

import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db/client';
import {
  VIBE, MAX_CONCEPT_LEVEL, levelFromXp, nextStreak, gradeAnswer, badgeEarned, progressPct,
} from './rules';

type Tx = Prisma.TransactionClient;

export class NotFoundError extends Error {}

export interface Options {
  /** Minutes east of UTC, from the X-Timezone-Offset header; used for streak days. */
  tzOffset?: number;
  now?: Date;
}

export interface EarnedBadge {
  slug: string;
  name: string;
  description: string;
  icon: string;
}

export interface ActivityOutcome {
  totalXp: number;
  level: number;
  levelUp: boolean;
  streak: number;
  newBadges: EarnedBadge[];
}

/** Serialise concurrent requests for the same user+item (double taps, retries). */
async function lock(tx: Tx, key: string) {
  await tx.$executeRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS l`;
}

async function applyActivity(tx: Tx, userId: string, xp: number, vibe: number, opts: Required<Options>) {
  const u = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { xp: true, level: true, streak: true, lastActiveAt: true },
  });
  const totalXp = u.xp + xp;
  const level = levelFromXp(totalXp);
  const streak = nextStreak(u.streak, u.lastActiveAt, opts.now, opts.tzOffset);
  await tx.user.update({
    where: { id: userId },
    data: { xp: totalXp, level, streak, lastActiveAt: opts.now, ...(vibe ? { vibeScore: { increment: vibe } } : {}) },
  });
  return { totalXp, level, levelUp: level > u.level, streak };
}

async function bumpMastery(tx: Tx, userId: string, slugs: string[], now: Date) {
  if (!slugs.length) return;
  // concept_mastery has a foreign key to concepts. A lesson can name a concept that was never
  // created (generation stopped part-way, seeded data); skip it rather than fail the request.
  const known = await tx.concept.findMany({ where: { slug: { in: slugs } }, select: { slug: true } });
  for (const { slug: conceptSlug } of known) {
    const existing = await tx.conceptMastery.findUnique({
      where: { userId_conceptSlug: { userId, conceptSlug } },
      select: { level: true },
    });
    const level = Math.min(MAX_CONCEPT_LEVEL, (existing?.level ?? 0) + 1);
    await tx.conceptMastery.upsert({
      where: { userId_conceptSlug: { userId, conceptSlug } },
      create: { userId, conceptSlug, level, lastSeenAt: now },
      update: { level, lastSeenAt: now },
    });
  }
}

async function refreshEnrollment(tx: Tx, userId: string, courseId: string, now: Date) {
  const [total, done] = await Promise.all([
    tx.lesson.count({ where: { module: { courseId } } }),
    tx.userProgress.count({ where: { userId, status: 'COMPLETED', lesson: { module: { courseId } } } }),
  ]);
  const pct = progressPct(done, total);
  const complete = total > 0 && done >= total;
  const existing = await tx.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { completedAt: true },
  });
  await tx.enrollment.upsert({
    where: { userId_courseId: { userId, courseId } },
    create: { userId, courseId, progressPct: pct, lastAccessAt: now, completedAt: complete ? now : null },
    // Keep the original completion date if the course was already finished.
    update: { progressPct: pct, lastAccessAt: now, completedAt: complete ? (existing?.completedAt ?? now) : null },
  });
  return { pct, completedLessons: done, totalLessons: total, courseCompleted: complete };
}

export async function awardBadges(tx: Tx, userId: string): Promise<EarnedBadge[]> {
  const [user, lessonsCompleted, reposImported, badges, owned] = await Promise.all([
    tx.user.findUniqueOrThrow({ where: { id: userId }, select: { xp: true, streak: true } }),
    tx.userProgress.count({ where: { userId, status: 'COMPLETED', lessonId: { not: null } } }),
    tx.repository.count({ where: { userId } }),
    tx.badge.findMany(),
    tx.userBadge.findMany({ where: { userId }, select: { badgeId: true } }),
  ]);
  const have = new Set(owned.map((b) => b.badgeId));
  const stats = { xp: user.xp, streak: user.streak, lessonsCompleted, reposImported };
  const earned = badges.filter((b) => !have.has(b.id) && badgeEarned(b, stats));
  if (earned.length) {
    await tx.userBadge.createMany({ data: earned.map((b) => ({ userId, badgeId: b.id })), skipDuplicates: true });
  }
  return earned.map(({ slug, name, description, icon }) => ({ slug, name, description, icon }));
}

/** For actions outside a lesson/quiz (e.g. importing a repo) that can unlock badges. */
export function awardBadgesFor(userId: string) {
  return db.$transaction((tx) => awardBadges(tx, userId));
}

function withDefaults(opts: Options): Required<Options> {
  return { tzOffset: opts.tzOffset ?? 0, now: opts.now ?? new Date() };
}

// ─── Lessons ──────────────────────────────────────────────────────────────────

export interface LessonCompletion extends ActivityOutcome {
  xpEarned: number;
  alreadyCompleted: boolean;
  courseId: string;
  progressPct: number;
  completedLessons: number;
  totalLessons: number;
  courseCompleted: boolean;
}

export async function completeLesson(userId: string, lessonId: string, options: Options = {}): Promise<LessonCompletion> {
  const opts = withDefaults(options);
  return db.$transaction(async (tx) => {
    await lock(tx, `lesson:${userId}:${lessonId}`);
    const lesson = await tx.lesson.findUnique({
      where: { id: lessonId },
      select: { xpReward: true, conceptsCovered: true, moduleId: true, module: { select: { courseId: true } } },
    });
    if (!lesson) throw new NotFoundError('Lesson not found');
    const courseId = lesson.module.courseId;

    const existing = await tx.userProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { status: true },
    });

    if (existing?.status === 'COMPLETED') {
      const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { xp: true, level: true, streak: true } });
      const e = await refreshEnrollment(tx, userId, courseId, opts.now);
      return {
        xpEarned: 0, alreadyCompleted: true, courseId, progressPct: e.pct, completedLessons: e.completedLessons,
        totalLessons: e.totalLessons, courseCompleted: e.courseCompleted,
        totalXp: u.xp, level: u.level, levelUp: false, streak: u.streak, newBadges: [],
      };
    }

    const xpEarned = lesson.xpReward;
    await tx.userProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: { userId, lessonId, moduleId: lesson.moduleId, status: 'COMPLETED', completedAt: opts.now, xpEarned },
      update: { status: 'COMPLETED', completedAt: opts.now, xpEarned },
    });
    const activity = await applyActivity(tx, userId, xpEarned, VIBE.lesson, opts);
    await bumpMastery(tx, userId, lesson.conceptsCovered, opts.now);
    const e = await refreshEnrollment(tx, userId, courseId, opts.now);
    const newBadges = await awardBadges(tx, userId);

    return {
      xpEarned, alreadyCompleted: false, courseId, progressPct: e.pct, completedLessons: e.completedLessons,
      totalLessons: e.totalLessons, courseCompleted: e.courseCompleted, ...activity, newBadges,
    };
  }, { timeout: 20_000 });
}

// ─── Quizzes ──────────────────────────────────────────────────────────────────

export interface QuizOutcome extends ActivityOutcome {
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string;
  xpEarned: number;
  /** True when this quiz was already answered correctly before — no XP the second time. */
  alreadyAnswered: boolean;
}

export async function answerQuiz(userId: string, quizId: string, answer: string, options: Options = {}): Promise<QuizOutcome> {
  const opts = withDefaults(options);
  return db.$transaction(async (tx) => {
    await lock(tx, `quiz:${userId}:${quizId}`);
    const quiz = await tx.quiz.findUnique({
      where: { id: quizId },
      select: { options: true, correctAnswer: true, explanation: true, xpReward: true, lesson: { select: { conceptsCovered: true } } },
    });
    if (!quiz) throw new NotFoundError('Quiz not found');

    const grade = gradeAnswer(quiz.options, quiz.correctAnswer, answer);
    const [previousCorrect, previousAttempts] = await Promise.all([
      tx.quizAttempt.count({ where: { userId, quizId, isCorrect: true } }),
      tx.quizAttempt.count({ where: { userId, quizId } }),
    ]);
    const alreadyAnswered = previousCorrect > 0;
    const firstCorrect = grade.isCorrect && !alreadyAnswered;
    const xpEarned = firstCorrect ? quiz.xpReward : 0;
    // Vibe rewards effort once per quiz, so retrying wrong answers can't farm it.
    const vibe = firstCorrect ? VIBE.quizCorrect : previousAttempts === 0 ? VIBE.quizWrong : 0;

    await tx.quizAttempt.create({
      data: { userId, quizId, answer, isCorrect: grade.isCorrect, xpEarned, attemptedAt: opts.now },
    });
    const activity = await applyActivity(tx, userId, xpEarned, vibe, opts);
    if (firstCorrect) await bumpMastery(tx, userId, quiz.lesson.conceptsCovered, opts.now);
    const newBadges = await awardBadges(tx, userId);

    return {
      isCorrect: grade.isCorrect, correctAnswer: grade.correctAnswer, explanation: quiz.explanation,
      xpEarned, alreadyAnswered, ...activity, newBadges,
    };
  }, { timeout: 20_000 });
}
