// POST /api/lessons/[id]/explain — feedback on how someone explains a function in their own words.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AIError } from '@/lib/ai';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { giveFeedback, type Feedback } from '@/lib/lessons/feedback';
import type { LogicContent } from '@/lib/lessons/types';
import { readableBy } from '@/lib/queries/repository-access';
import type { APIResponse } from '@/lib/types/index';
import { EXPLANATION_LENGTH } from '@/lib/utils/explanation';
import { rateLimit } from '@/lib/utils/rate-limit';

const bodySchema = z.object({ text: z.string().trim().min(EXPLANATION_LENGTH.min).max(EXPLANATION_LENGTH.max) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json<APIResponse>({ success: false, error: `Write between ${EXPLANATION_LENGTH.min} and ${EXPLANATION_LENGTH.max} characters.` }, { status: 422 });
  }

  const { id } = await params;
  const lesson = await db.lesson.findUnique({
    where: { id, kind: 'LOGIC', module: { course: { repository: readableBy(userId) } } },
    select: { id: true, summary: true, patterns: true, logic: true },
  });
  if (!lesson?.logic) return NextResponse.json<APIResponse>({ success: false, error: 'Lesson not found' }, { status: 404 });

  if (!rateLimit(`explain:${userId}`, 20, 60 * 60_000).success) {
    return NextResponse.json<APIResponse>(
      { success: false, error: 'That’s a lot of explaining for one hour. Try again later.', code: 'RATE_LIMITED' },
      { status: 429 },
    );
  }

  try {
    const feedback = await giveFeedback(userId, lesson, lesson.logic as unknown as LogicContent, body.data.text);
    return NextResponse.json<APIResponse<Feedback>>({ success: true, data: feedback });
  } catch (error) {
    if (!(error instanceof AIError)) throw error;
    return NextResponse.json<APIResponse>({ success: false, error: 'There’s no feedback right now.', code: error.problem }, { status: 503 });
  }
}
