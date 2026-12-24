// POST /api/progress/complete-lesson — marks a lesson as finished. Doing it twice counts once.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { completeLesson } from '@/lib/learning/progress';
import type { LessonDone } from '@/lib/learning/types';
import type { APIResponse } from '@/lib/types/index';

const bodySchema = z.object({ lessonId: z.string().min(1).max(100) });

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'lessonId is needed.' }, { status: 422 });
  }

  const done = await completeLesson(session.user.id, body.data.lessonId);
  if (!done) return NextResponse.json<APIResponse>({ success: false, error: 'Lesson not found' }, { status: 404 });
  return NextResponse.json<APIResponse<LessonDone>>({ success: true, data: done });
}
