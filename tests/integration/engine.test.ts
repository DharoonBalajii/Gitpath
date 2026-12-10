// Runs the real progress engine against a throwaway database.
//   TEST_DATABASE_URL=postgresql://…/gitpath_test pnpm test
// Skipped without TEST_DATABASE_URL. Refuses any database whose name doesn't contain "test",
// because Prisma would otherwise fall back to DATABASE_URL from .env.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import type { PrismaClient } from '@prisma/client';

const url = process.env.TEST_DATABASE_URL;
const run = !!url && /test/i.test(new URL(url).pathname);
if (run) process.env.DATABASE_URL = url;

describe.skipIf(!run)('progress engine (database)', () => {
  let db: PrismaClient;
  let engine: typeof import('@/lib/progress/engine');
  let userId: string, courseId: string, lessons: string[], quizId: string, letterQuizId: string, freeQuizId: string;
  const day = (n: number, h = 12) => new Date(Date.UTC(2026, 2, n, h));

  beforeAll(async () => {
    ({ db } = await import('@/lib/db/client'));
    engine = await import('@/lib/progress/engine');
    const name = (await db.$queryRaw<{ d: string }[]>`SELECT current_database() AS d`)[0]!.d;
    if (!/test/i.test(name)) throw new Error(`refusing to run against ${name}`);
  });

  afterAll(async () => db?.$disconnect());

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE users, repositories, badges RESTART IDENTITY CASCADE',
    );
    await db.concept.deleteMany();
    await db.concept.create({
      data: { slug: 'git-basics', name: 'Git basics', category: 'devops', description: 'd', difficulty: 'BEGINNER' },
    });
    const user = await db.user.create({ data: { email: 'test@example.com', name: 'Test' } });
    userId = user.id;
    const repo = await db.repository.create({
      data: { owner: 'o', name: 'r', fullName: 'o/r', githubUrl: 'https://github.com/o/r', userId },
    });
    const course = await db.course.create({
      data: { repositoryId: repo.id, title: 'C', description: 'd', difficulty: 'BEGINNER', estimatedHours: 1 },
    });
    courseId = course.id;
    const mod = await db.module.create({
      data: { courseId, order: 1, title: 'M', description: 'd', conceptSlug: 'git-basics' },
    });
    lessons = [];
    for (let i = 1; i <= 3; i++) {
      const l = await db.lesson.create({
        data: {
          moduleId: mod.id, order: i, title: `L${i}`, description: 'd', difficulty: 'BEGINNER', estimatedMinutes: 5,
          explanation: 'e', codeSnippets: [], realWorldAnalogy: 'a', summary: 's', practiceTask: 'p',
          conceptsCovered: ['git-basics', 'never-created'], xpReward: 40,
        },
      });
      lessons.push(l.id);
    }
    const q = (data: Record<string, unknown>) => db.quiz.create({
      data: { lessonId: lessons[0]!, question: 'q', explanation: 'because', difficulty: 'BEGINNER', xpReward: 15, ...data } as never,
    });
    quizId = (await q({ type: 'MULTIPLE_CHOICE', options: ['merge', 'rebase', 'reset'], correctAnswer: 'rebase' })).id;
    letterQuizId = (await q({ type: 'MULTIPLE_CHOICE', options: ['A) merge', 'B) rebase'], correctAnswer: 'B' })).id;
    freeQuizId = (await q({ type: 'CODE_COMPLETION', correctAnswer: 'git status' })).id;
    await db.badge.createMany({
      data: [
        { slug: 'first-lesson', name: 'First', description: 'd', icon: '🎯', condition: { type: 'lessons', value: 1 } },
        { slug: 'streak-3', name: 'Streak', description: 'd', icon: '🔥', condition: { type: 'streak', value: 3 } },
        { slug: 'xp-100', name: 'Century', description: 'd', icon: '💯', xpThreshold: 100 },
        { slug: 'importer', name: 'Importer', description: 'd', icon: '📦', condition: { type: 'repos', value: 1 } },
      ],
    });
  });

  it('completing a lesson awards XP, progress, mastery and badges exactly once', async () => {
    const r = await engine.completeLesson(userId, lessons[0]!, { now: day(1) });
    expect(r).toMatchObject({
      xpEarned: 40, alreadyCompleted: false, courseId, totalXp: 40, level: 1, levelUp: false, streak: 1,
      completedLessons: 1, totalLessons: 3, progressPct: 33.3, courseCompleted: false,
    });
    expect(r.newBadges.map((b) => b.slug).sort()).toEqual(['first-lesson', 'importer']);

    const again = await engine.completeLesson(userId, lessons[0]!, { now: day(1) });
    expect(again).toMatchObject({ xpEarned: 0, alreadyCompleted: true, totalXp: 40, newBadges: [] });

    const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(u.xp).toBe(40);
    expect(u.vibeScore).toBe(50);
    const m = await db.conceptMastery.findUniqueOrThrow({ where: { userId_conceptSlug: { userId, conceptSlug: 'git-basics' } } });
    expect(m.level).toBe(1);
  });

  it('parallel double-taps only count once', async () => {
    const results = await Promise.all([1, 2, 3].map(() => engine.completeLesson(userId, lessons[1]!, { now: day(1) })));
    expect(results.filter((r) => !r.alreadyCompleted)).toHaveLength(1);
    const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(u.xp).toBe(40);
  });

  it('finishing every lesson completes the course, levels up and caps mastery', async () => {
    let last;
    for (const id of lessons) last = await engine.completeLesson(userId, id, { now: day(1) });
    expect(last).toMatchObject({ totalXp: 120, level: 2, levelUp: true, progressPct: 100, courseCompleted: true });
    expect(last!.newBadges.map((b) => b.slug)).toContain('xp-100');
    const e = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId, courseId } } });
    expect(e.completedAt).not.toBeNull();
    const extra = await engine.completeLesson(userId, lessons[0]!, { now: day(5) });
    expect(extra.courseCompleted).toBe(true);
    const e2 = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId, courseId } } });
    expect(e2.completedAt).toEqual(e.completedAt); // original completion date kept
    const m = await db.conceptMastery.findFirstOrThrow({ where: { userId } });
    expect(m.level).toBe(3);
  });

  it('quiz XP is only paid for the first correct answer; vibe cannot be farmed', async () => {
    const wrong = await engine.answerQuiz(userId, quizId, 'merge', { now: day(1) });
    expect(wrong).toMatchObject({ isCorrect: false, correctAnswer: 'rebase', explanation: 'because', xpEarned: 0 });
    await engine.answerQuiz(userId, quizId, 'reset', { now: day(1) });
    const right = await engine.answerQuiz(userId, quizId, 'rebase', { now: day(1) });
    expect(right).toMatchObject({ isCorrect: true, xpEarned: 15, alreadyAnswered: false, totalXp: 15 });
    const repeat = await engine.answerQuiz(userId, quizId, 'rebase', { now: day(1) });
    expect(repeat).toMatchObject({ isCorrect: true, xpEarned: 0, alreadyAnswered: true, totalXp: 15 });

    const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
    expect(u.xp).toBe(15);
    expect(u.vibeScore).toBe(5 + 15); // first attempt + first correct only
    expect(await db.quizAttempt.count({ where: { userId, quizId } })).toBe(4);
  });

  it('grades letter-style and free-text answers server-side', async () => {
    expect(await engine.answerQuiz(userId, letterQuizId, 'B) rebase')).toMatchObject({ isCorrect: true, correctAnswer: 'B) rebase' });
    expect(await engine.answerQuiz(userId, freeQuizId, 'GIT  STATUS;')).toMatchObject({ isCorrect: true });
  });

  it('builds streaks across days in the user timezone, and resets after a gap', async () => {
    expect((await engine.answerQuiz(userId, quizId, 'merge', { now: day(1) })).streak).toBe(1);
    expect((await engine.answerQuiz(userId, quizId, 'merge', { now: day(2) })).streak).toBe(2);
    const third = await engine.answerQuiz(userId, quizId, 'merge', { now: day(3) });
    expect(third.streak).toBe(3);
    expect(third.newBadges.map((b) => b.slug)).toContain('streak-3');
    expect((await engine.answerQuiz(userId, quizId, 'merge', { now: day(6) })).streak).toBe(1);
    // 19:00 UTC on the 6th is the 7th in IST → next day.
    expect((await engine.answerQuiz(userId, quizId, 'merge', { now: day(6, 19), tzOffset: 330 })).streak).toBe(2);
  });

  it('throws NotFoundError for unknown ids', async () => {
    await expect(engine.completeLesson(userId, 'nope')).rejects.toBeInstanceOf(engine.NotFoundError);
    await expect(engine.answerQuiz(userId, 'nope', 'x')).rejects.toBeInstanceOf(engine.NotFoundError);
  });

  it('review queue holds wrong answers until they are fixed', async () => {
    const { countMistakes, recentActivity } = await import('@/lib/mobile/activity');
    expect(await countMistakes(userId)).toBe(0);
    await engine.answerQuiz(userId, quizId, 'merge', { now: day(1) });
    await engine.answerQuiz(userId, freeQuizId, 'git log', { now: day(1) });
    expect(await countMistakes(userId)).toBe(2);
    await engine.answerQuiz(userId, quizId, 'rebase', { now: day(2) });
    expect(await countMistakes(userId)).toBe(1);
    await engine.completeLesson(userId, lessons[0]!, { now: day(2) });
    const a = await recentActivity(userId, day(2, 20), 0);
    expect(a.today).toMatchObject({ date: '2026-03-02', xp: 55, lessons: 1, active: true, goalMet: true });
    expect(a.week[5]).toMatchObject({ date: '2026-03-01', xp: 0, active: true });
  });

  it('awardBadgesFor awards repo badges outside lessons, once', async () => {
    expect((await engine.awardBadgesFor(userId)).map((b) => b.slug)).toEqual(['importer']);
    expect(await engine.awardBadgesFor(userId)).toEqual([]);
  });
});
