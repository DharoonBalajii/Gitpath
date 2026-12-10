// POST /api/progress/quiz-answer { quizId, answer } — used by the lesson template's QuizBlock.
// Any client-sent `isCorrect` is ignored: answers are graded on the server (lib/progress/engine).

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { answerQuiz, NotFoundError } from '@/lib/progress/engine';
import { parseTzOffset } from '@/lib/progress/rules';
import { rateLimit } from '@/lib/utils/rate-limit';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ quizId: z.string().min(1), answer: z.string().trim().min(1).max(5000) });

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;
  if (!rateLimit(`quiz:${userId}`, 120, 60 * 1000).success) {
    return NextResponse.json({ success: false, error: 'Slow down a little.', code: 'RATE_LIMITED' }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'quizId and answer required' }, { status: 422 });
  }
  try {
    const r = await answerQuiz(userId, parsed.data.quizId, parsed.data.answer, {
      tzOffset: parseTzOffset(req.headers.get('x-timezone-offset')),
    });
    return NextResponse.json({ success: true, data: { ...r, newLevel: r.level } });
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ success: false, error: err.message }, { status: 404 });
    throw err;
  }
}
