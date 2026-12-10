// GET /api/mobile/courses?q=react&page=1 — search every generated course
// by title, repository, language or tag. Includes the caller's progress.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;
const query = z.object({
  q: z.string().trim().max(80).default(''),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return fail('Invalid search', 400);
  const { q, page } = parsed.data;

  const where: Prisma.CourseWhereInput = {
    generationStatus: { in: ['COMPLETED', 'PARTIAL'] },
    ...(q && {
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { language: { equals: q, mode: 'insensitive' } },
        { framework: { equals: q, mode: 'insensitive' } },
        { tags: { has: q.toLowerCase() } },
        { repository: { fullName: { contains: q, mode: 'insensitive' } } },
      ],
    }),
  };

  const [total, courses] = await Promise.all([
    db.course.count({ where }),
    db.course.findMany({
      where,
      orderBy: [{ enrollments: { _count: 'desc' } }, { createdAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, title: true, description: true, difficulty: true, estimatedHours: true,
        totalLessons: true, totalXP: true, generationStatus: true, language: true, framework: true,
        repository: { select: { id: true, fullName: true, owner: true, language: true, stars: true } },
        enrollments: { where: { userId }, select: { progressPct: true } },
      },
    }),
  ]);

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      total,
      page,
      hasMore: page * PAGE_SIZE < total,
      items: courses.map(({ enrollments, ...c }) => ({ ...c, progressPct: enrollments[0]?.progressPct ?? null })),
    },
  });
}
