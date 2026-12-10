// POST /api/quiz/[id]/attempt — submit a quiz answer.
// Graded on the server; XP only for the first correct answer to each quiz (see lib/progress/engine).

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { answerQuiz, NotFoundError } from '@/lib/progress/engine';
import { parseTzOffset } from '@/lib/progress/rules';
import { rateLimit } from '@/lib/utils/rate-limit';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

const attemptSchema = z.object({
  answer: z.string().trim().min(1).max(5000),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;
  if (!rateLimit(`quiz:${userId}`, 120, 60 * 1000).success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Slow down a little.', code: 'RATE_LIMITED' }, { status: 429 });
  }

  const parsed = attemptSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Answer is required' }, { status: 422 });
  }

  const { id } = await params;
  try {
    const result = await answerQuiz(userId, id, parsed.data.answer, {
      tzOffset: parseTzOffset(req.headers.get('x-timezone-offset')),
    });
    return NextResponse.json<APIResponse>({ success: true, data: result });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return NextResponse.json<APIResponse>({ success: false, error: err.message }, { status: 404 });
    }
    throw err;
  }
}
