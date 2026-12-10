// GET /api/mobile/repositories/:id/status — JSON snapshot of the import pipeline
// (the web uses the SSE endpoint; polling is simpler and battery-friendlier on mobile).
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return fail('Unauthorized', 401);
  const { id } = await params;

  const repo = await db.repository.findUnique({
    where: { id },
    select: {
      id: true, fullName: true, cloneStatus: true, analysisStatus: true,
      courses: { take: 1, select: { id: true, title: true, generationStatus: true, generationError: true } },
      aiJobs: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, errorMessage: true } },
    },
  });
  if (!repo) return fail('Repository not found', 404);

  const course = repo.courses[0] ?? null;
  const failed =
    repo.cloneStatus === 'FAILED' || repo.analysisStatus === 'FAILED' || course?.generationStatus === 'FAILED';
  const step =
    repo.cloneStatus !== 'CLONED' ? 'clone'
    : repo.analysisStatus !== 'ANALYZED' ? 'analyze'
    : course?.generationStatus === 'COMPLETED' || course?.generationStatus === 'PARTIAL' ? 'ready'
    : 'generate';

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      id: repo.id,
      fullName: repo.fullName,
      step,
      failed,
      error: failed ? (course?.generationError ?? repo.aiJobs[0]?.errorMessage ?? 'Import failed') : null,
      cloneStatus: repo.cloneStatus,
      analysisStatus: repo.analysisStatus,
      courseStatus: course?.generationStatus ?? null,
      courseId: course?.id ?? null,
      courseTitle: course?.title ?? null,
    },
  });
}
