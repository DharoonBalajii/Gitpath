// POST /api/lessons/[id]/complete — mark a lesson complete (idempotent).
// Awards XP once, updates level, streak, concept mastery, course progress and badges.

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { completeLesson, NotFoundError } from '@/lib/progress/engine';
import { parseTzOffset } from '@/lib/progress/rules';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await params;
  try {
    const result = await completeLesson(session.user.id, id, {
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
