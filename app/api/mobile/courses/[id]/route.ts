// GET /api/mobile/courses/:id — course path (modules → lessons) with the user's state per lesson.
// Lesson state: 'completed' | 'current' (first unfinished) | 'upcoming'.
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);
  const { id } = await params;

  const course = await db.course.findUnique({
    where: { id },
    select: {
      id: true, title: true, description: true, difficulty: true, estimatedHours: true,
      totalLessons: true, totalXP: true, learningGoals: true, tags: true, generationStatus: true,
      repository: { select: { id: true, fullName: true, description: true, language: true, stars: true, githubUrl: true } },
      modules: {
        orderBy: { order: 'asc' },
        select: {
          id: true, order: true, title: true, description: true,
          lessons: {
            orderBy: { order: 'asc' },
            select: {
              id: true, order: true, title: true, difficulty: true, estimatedMinutes: true, xpReward: true,
              _count: { select: { quizzes: true } },
              progress: { where: { userId }, select: { status: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return fail('Course not found', 404);

  let foundCurrent = false;
  let completed = 0;
  let total = 0;
  const modules = course.modules.map((m) => ({
    ...m,
    lessons: m.lessons.map(({ progress, _count, ...l }) => {
      total++;
      const done = progress[0]?.status === 'COMPLETED';
      if (done) completed++;
      const state = done ? 'completed' : !foundCurrent ? ((foundCurrent = true), 'current') : 'upcoming';
      return { ...l, quizCount: _count.quizzes, state };
    }),
  }));

  // Opening a course enrolls you, so it appears under "Continue learning".
  await db.enrollment.upsert({
    where: { userId_courseId: { userId, courseId: id } },
    create: { userId, courseId: id, lastAccessAt: new Date(), progressPct: total ? (completed / total) * 100 : 0 },
    update: { lastAccessAt: new Date() },
  });

  return NextResponse.json<APIResponse>({
    success: true,
    data: { ...course, modules, completedLessons: completed, progressPct: total ? (completed / total) * 100 : 0 },
  });
}
