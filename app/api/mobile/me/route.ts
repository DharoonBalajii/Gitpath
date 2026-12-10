// GET    /api/mobile/me — profile, stats and badges for the signed-in user
// DELETE /api/mobile/me — sign out (revokes this device's session token)
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { auth, bearerToken } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import { dayNumber, displayStreak, parseTzOffset, xpProgressInLevel } from '@/lib/progress/rules';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const [user, lessonsCompleted, attempts, correct, enrollments, badges, earned, mastery] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, image: true, githubUsername: true,
        xp: true, level: true, streak: true, lastActiveAt: true, createdAt: true,
      },
    }),
    db.userProgress.count({ where: { userId, status: 'COMPLETED', lessonId: { not: null } } }),
    db.quizAttempt.count({ where: { userId } }),
    db.quizAttempt.count({ where: { userId, isCorrect: true } }),
    db.enrollment.findMany({ where: { userId }, select: { completedAt: true } }),
    db.badge.findMany({ orderBy: [{ xpThreshold: 'asc' }, { name: 'asc' }] }),
    db.userBadge.findMany({ where: { userId }, select: { badgeId: true, awardedAt: true } }),
    db.conceptMastery.findMany({
      where: { userId },
      orderBy: { level: 'desc' },
      take: 12,
      select: { level: true, concept: { select: { slug: true, name: true, category: true } } },
    }),
  ]);
  if (!user) return fail('User not found', 404);

  const earnedAt = new Map(earned.map((b) => [b.badgeId, b.awardedAt]));
  const progress = xpProgressInLevel(user.xp, user.level);
  const { lastActiveAt, ...publicUser } = user;
  const tz = parseTzOffset(req.headers.get('x-timezone-offset'));
  const streak = displayStreak(user.streak, lastActiveAt, new Date(), tz);
  const rank = (await db.user.count({ where: { xp: { gt: user.xp } } })) + 1;

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      user: { ...publicUser, streak },
      stats: {
        rank,
        lessonsCompleted,
        quizAttempts: attempts,
        quizAccuracy: attempts ? Math.round((correct / attempts) * 100) : null,
        coursesStarted: enrollments.length,
        coursesCompleted: enrollments.filter((e) => e.completedAt).length,
        xpToNextLevel: Math.max(0, progress.needed - progress.current),
        levelProgress: progress.pct / 100,
        activeToday: lastActiveAt ? dayNumber(lastActiveAt, tz) === dayNumber(new Date(), tz) : false,
      },
      badges: badges.map((b) => ({
        id: b.id, slug: b.slug, name: b.name, description: b.description, icon: b.icon,
        earnedAt: earnedAt.get(b.id) ?? null,
      })),
      concepts: mastery.map((m) => ({ ...m.concept, level: m.level })),
    },
  });
}

export async function DELETE() {
  const token = bearerToken((await headers()).get('authorization'));
  if (token) await db.session.deleteMany({ where: { sessionToken: token } });
  return NextResponse.json<APIResponse>({ success: true });
}
