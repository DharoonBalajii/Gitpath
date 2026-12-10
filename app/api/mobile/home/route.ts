// GET /api/mobile/home — everything the Home tab needs in one round trip.
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import { displayStreak, parseTzOffset } from '@/lib/progress/rules';
import { nextLessonFor } from '@/lib/mobile/courses';
import { countMistakes, recentActivity } from '@/lib/mobile/activity';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

const courseCard = {
  id: true, title: true, description: true, difficulty: true, estimatedHours: true,
  totalLessons: true, totalXP: true, generationStatus: true, language: true, framework: true,
  repository: { select: { id: true, fullName: true, owner: true, language: true, stars: true } },
} as const;

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const now = new Date();
  const tz = parseTzOffset(req.headers.get('x-timezone-offset'));
  const [user, enrollments, myRepos, discover, activity, reviewCount] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, image: true, githubUsername: true, xp: true, level: true, streak: true, lastActiveAt: true },
    }),
    db.enrollment.findMany({
      where: { userId },
      orderBy: { lastAccessAt: 'desc' },
      take: 6,
      select: { progressPct: true, lastAccessAt: true, completedAt: true, course: { select: courseCard } },
    }),
    db.repository.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true, fullName: true, language: true, stars: true, cloneStatus: true, analysisStatus: true,
        createdAt: true, courses: { take: 1, select: { id: true, title: true, generationStatus: true } },
      },
    }),
    db.course.findMany({
      where: { generationStatus: 'COMPLETED', enrollments: { none: { userId } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: courseCard,
    }),
    recentActivity(userId, now, tz),
    countMistakes(userId),
  ]);
  if (!user) return fail('User not found', 404);
  const { lastActiveAt, ...me } = user;
  const streak = displayStreak(user.streak, lastActiveAt, now, tz);

  const continueLearning = await Promise.all(
    enrollments.map(async (e) => ({
      ...e.course,
      progressPct: e.progressPct,
      lastAccessAt: e.lastAccessAt,
      completed: Boolean(e.completedAt),
      nextLesson: e.completedAt ? null : await nextLessonFor(userId, e.course.id),
    })),
  );

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      user: { ...me, streak }, continueLearning, myRepositories: myRepos, discover,
      today: activity.today, week: activity.week, reviewCount,
    },
  });
}
