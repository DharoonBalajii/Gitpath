// GET /api/lessons/[id] — get a lesson, with its questions but not their answers

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { PRACTICE_ONLY } from '@/lib/learning/questions';
import { readableBy } from '@/lib/queries/repository-access';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  const lesson = await db.lesson.findUnique({
    where: { id, module: { course: { repository: readableBy(session.user.id) } } },
    include: {
      // Without the answers. POST /api/answers says whether one is right.
      quizzes: {
        where: { type: { notIn: PRACTICE_ONLY } },
        orderBy: { order: 'asc' },
        select: { id: true, type: true, question: true, options: true, codeContext: true, difficulty: true, xpReward: true, pattern: true },
      },
      module: {
        select: {
          title: true,
          conceptSlug: true,
          order: true,
          course: {
            select: {
              id: true,
              title: true,
              repositoryId: true,
              repository: { select: { fullName: true, graph: { select: { conceptTags: true } } } },
            },
          },
        },
      },
      progress: {
        where: { userId: session.user.id },
        select: { status: true, completedAt: true, xpEarned: true },
      },
    },
  });

  if (!lesson) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Lesson not found' }, { status: 404 });
  }

  return NextResponse.json<APIResponse>({ success: true, data: lesson });
}
