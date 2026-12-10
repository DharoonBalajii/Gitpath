// GET /api/mobile/leaderboard — top learners by XP plus the caller's own rank.
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import { displayStreak, parseTzOffset } from '@/lib/progress/rules';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const select = { id: true, name: true, image: true, githubUsername: true, xp: true, level: true, streak: true, lastActiveAt: true };
  const [top, me] = await Promise.all([
    db.user.findMany({ where: { deletionRequestedAt: null }, orderBy: [{ xp: 'desc' }, { createdAt: 'asc' }], take: 50, select }),
    db.user.findUnique({ where: { id: userId }, select }),
  ]);
  if (!me) return fail('User not found', 404);
  const now = new Date();
  const tz = parseTzOffset(req.headers.get('x-timezone-offset'));
  const view = <T extends { streak: number; lastActiveAt: Date | null }>({ lastActiveAt, ...u }: T) => ({
    ...u,
    streak: displayStreak(u.streak, lastActiveAt, now, tz),
  });
  const myRank = (await db.user.count({ where: { xp: { gt: me.xp }, deletionRequestedAt: null } })) + 1;

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      entries: top.map((u, i) => ({ ...view(u), rank: i + 1, isMe: u.id === userId })),
      me: { ...view(me), rank: myRank },
    },
  });
}
