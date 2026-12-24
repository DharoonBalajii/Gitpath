// POST /api/lessons/[id]/write — writes a lesson that someone is the first to open.
// Answers when it's written, or at once with 202 if somebody else's visit is writing it already.

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { writeLesson } from '@/lib/lessons/write';
import { readableBy } from '@/lib/queries/repository-access';
import type { APIResponse } from '@/lib/types/index';
import { rateLimit } from '@/lib/utils/rate-limit';

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const { id } = await params;
  const lesson = await db.lesson.findUnique({
    where: { id, module: { course: { repository: readableBy(userId) } } },
    select: { id: true },
  });
  if (!lesson) return NextResponse.json<APIResponse>({ success: false, error: 'Lesson not found' }, { status: 404 });

  // The page asks again every few seconds while it waits, which is about 20 times a minute
  const limit = rateLimit(`write:${userId}`, 60, 60_000);
  if (!limit.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Too many requests. Wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
  }

  const result = await writeLesson(id, userId);
  switch (result.status) {
    case 'ready':
      return NextResponse.json<APIResponse>({ success: true });
    case 'writing':
      return NextResponse.json<APIResponse>({ success: true }, { status: 202 });
    case 'missing':
      return NextResponse.json<APIResponse>({ success: false, error: 'Lesson not found' }, { status: 404 });
    case 'failed':
      return NextResponse.json<APIResponse>({ success: false, error: 'The lesson couldn’t be written.', code: result.problem }, { status: 503 });
  }
}
