// POST /api/problems/[number] — remembers how someone got on with a LeetCode problem.
// They say so themselves: LeetCode doesn't tell other sites.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { problemByNumber } from '@/lib/logic/patterns/problems';
import type { APIResponse } from '@/lib/types/index';

const bodySchema = z.object({ status: z.enum(['SOLVED', 'STUCK']).nullable() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ number: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const number = Number((await params).number);
  if (!problemByNumber(number)) {
    return NextResponse.json<APIResponse>({ success: false, error: 'We don’t have this problem.' }, { status: 404 });
  }
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'The status has to be SOLVED, STUCK or null.' }, { status: 422 });
  }

  const { status } = body.data;
  if (status) {
    const where = { userId_number: { userId, number } };
    await db.problemProgress.upsert({ where, create: { userId, number, status }, update: { status } });
  } else {
    await db.problemProgress.deleteMany({ where: { userId, number } });
  }
  return NextResponse.json<APIResponse>({ success: true });
}
