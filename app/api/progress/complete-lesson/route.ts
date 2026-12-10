// POST /api/progress/complete-lesson { lessonId } — used by the lesson template.
// Same rules as /api/lessons/[id]/complete (lib/progress/engine). A client-sent `quizXp` is
// ignored: quiz XP is awarded per answer by /api/progress/quiz-answer.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { completeLesson, NotFoundError } from '@/lib/progress/engine';
import { parseTzOffset } from '@/lib/progress/rules';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ lessonId: z.string().min(1) });

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: 'lessonId required' }, { status: 422 });
  try {
    const r = await completeLesson(session.user.id, parsed.data.lessonId, {
      tzOffset: parseTzOffset(req.headers.get('x-timezone-offset')),
    });
    return NextResponse.json({ success: true, data: { ...r, newLevel: r.level } });
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ success: false, error: err.message }, { status: 404 });
    throw err;
  }
}
