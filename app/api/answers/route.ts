// POST /api/answers — marks an answer to a question from a lesson, the library or practice.
// Works without signing in for questions from the library. Then nothing is saved.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { markAnswer } from '@/lib/learning/answer';
import { findQuestion } from '@/lib/learning/questions';
import type { Verdict } from '@/lib/learning/types';
import type { APIResponse } from '@/lib/types/index';

const bodySchema = z.object({ key: z.string().max(100), answer: z.string().max(4000) });

export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id ?? null;

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'A question and an answer are needed.' }, { status: 422 });
  }

  const { key, answer } = body.data;
  const question = await findQuestion(key, userId);
  if (!question) {
    return NextResponse.json<APIResponse>({ success: false, error: 'This question is no longer here.', code: 'NOT_FOUND' }, { status: 404 });
  }
  if (question.options.length > 0 && !question.options.includes(answer)) {
    // The lesson was written again since the page was opened
    return NextResponse.json<APIResponse>({ success: false, error: 'This question has changed. Reload the page.', code: 'CHANGED' }, { status: 409 });
  }

  const verdict = await markAnswer(question, answer, userId);
  return NextResponse.json<APIResponse<Verdict>>({ success: true, data: verdict });
}
