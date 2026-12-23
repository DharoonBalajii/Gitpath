// POST /api/tutor — a question about a project, answered as it's being written

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AIError, streamChat, type AIProblem } from '@/lib/ai';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { TUTOR } from '@/lib/lessons/prompts';
import { tutorBackground } from '@/lib/lessons/tutor';
import { logger } from '@/lib/logger';
import type { APIResponse } from '@/lib/types/index';
import { rateLimit } from '@/lib/utils/rate-limit';
import { MAX_QUESTION_LENGTH, QUESTIONS_PER_HOUR, type TutorEvent } from '@/lib/utils/tutor';

export const dynamic = 'force-dynamic';

/** Earlier questions that are sent along, with their answers. More would cost more and rarely helps. */
const REMEMBERED = 5;

const tutorMessageSchema = z.object({
  repositoryId: z.string().cuid(),
  lessonId: z.string().cuid().optional(),
  message: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  sessionId: z.string().cuid().optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const rl = rateLimit(`tutor:${userId}`, QUESTIONS_PER_HOUR, 60 * 60 * 1000);
  const resetsIn = String(Math.ceil((rl.resetAt - Date.now()) / 1000));
  /** Lets the panel say how many questions are left, and when they come back (in seconds) */
  const limitHeaders = { 'X-RateLimit-Remaining': String(rl.remaining), 'X-RateLimit-Reset': resetsIn };
  if (!rl.success) {
    return NextResponse.json<APIResponse>(
      { success: false, error: 'Tutor rate limit reached. Try again in an hour.', code: 'RATE_LIMITED' },
      { status: 429, headers: { ...limitHeaders, 'Retry-After': resetsIn } },
    );
  }

  const parsed = tutorMessageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Validation error' }, { status: 422 });
  }
  const { repositoryId, lessonId, message, sessionId } = parsed.data;

  const background = await tutorBackground(userId, repositoryId, lessonId);
  if (background === null) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Repository not found' }, { status: 404 });
  }

  const conversation =
    (sessionId && (await db.tutorSession.findUnique({ where: { id: sessionId, userId, repositoryId } }))) ||
    (await db.tutorSession.create({ data: { userId, repositoryId } }));
  const earlier = await earlierMessages(conversation.id);
  await db.tutorMessage.create({ data: { sessionId: conversation.id, userId, role: 'USER', content: message } });

  const stopped = new AbortController();
  async function* reply(): AsyncGenerator<TutorEvent> {
    // Sent first, so an answer that gets stopped part way still belongs to the conversation
    yield { sessionId: conversation.id };

    let answer = '';
    let problem: AIProblem | null = null;
    try {
      const pieces = streamChat({
        task: 'tutor',
        userId,
        instructions: TUTOR,
        background: background!,
        messages: [...earlier, { role: 'user', content: message }],
        signal: stopped.signal,
      });
      for await (const delta of pieces) {
        answer += delta;
        yield { delta };
      }
    } catch (error) {
      if (!(error instanceof AIError)) logger.error('[tutor] Could not answer', { error: String(error) });
      problem = error instanceof AIError ? error.problem : 'failed';
    }

    // Also when it was stopped, because that much of it has been read
    if (answer) await db.tutorMessage.create({ data: { sessionId: conversation.id, userId, role: 'ASSISTANT', content: answer } });
    yield problem ? { error: problem } : { done: true, sessionId: conversation.id };
  }

  const events = reply();
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async pull(controller) {
      const { done, value } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`data: ${JSON.stringify(value)}\n\n`));
    },
    // They pressed stop, or closed the page. Reads on to the end, which comes right away
    // now, so that what was written until here gets saved and counted.
    async cancel() {
      stopped.abort();
      while (!(await events.next()).done);
    },
  });

  return new Response(body, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...limitHeaders },
  });
}

/** The latest questions that got an answer, oldest first */
async function earlierMessages(sessionId: string): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
  const latest = await db.tutorMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
    take: REMEMBERED * 2,
    select: { role: true, content: true },
  });
  // One without an answer would leave two questions in a row
  return latest.reverse().flatMap((message, i, all) => {
    const answer = all[i + 1];
    if (message.role !== 'USER' || answer?.role !== 'ASSISTANT') return [];
    return [{ role: 'user' as const, content: message.content }, { role: 'assistant' as const, content: answer.content }];
  });
}
