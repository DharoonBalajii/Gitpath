// GET /api/repositories/[id]/status — how an import is going, as it happens (server-sent events)

import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { readableBy } from '@/lib/queries/repository-access';

export const dynamic = 'force-dynamic';

const CHECK_EVERY_MS = 2000;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 });
  }

  const { id } = await params;
  const where = { id, AND: readableBy(session.user.id) };

  if (!(await db.repository.findUnique({ where, select: { id: true } }))) {
    return new Response('Repository not found', { status: 404 });
  }

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const check = async () => {
        try {
          const status = await readStatus(where);
          if (closed) return;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(status)}\n\n`));
          if (status.done) {
            controller.close();
            return;
          }
        } catch {
          // The database was away for a moment, so try again
        }
        if (!closed) timer = setTimeout(check, CHECK_EVERY_MS);
      };
      await check();
    },
    cancel() {
      closed = true;
      clearTimeout(timer);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

async function readStatus(where: { id: string; AND: ReturnType<typeof readableBy> }) {
  const repository = await db.repository.findUnique({
    where,
    select: {
      cloneStatus: true,
      analysisStatus: true,
      courses: { select: { id: true, generationStatus: true, generationError: true }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  const course = repository?.courses[0];
  const reason =
    !repository ? 'This repository is no longer here.'
    : repository.cloneStatus === 'FAILED' ? 'We couldn’t get the code from GitHub. Import it again to retry.'
    : repository.analysisStatus === 'FAILED' ? 'We couldn’t read the code of this project.'
    : course?.generationStatus === 'FAILED' ? course.generationError
    : null;
  // There's no course yet if it failed earlier, but whoever is waiting has to know
  const courseStatus = reason ? 'FAILED' : (course?.generationStatus ?? null);
  return {
    cloneStatus: repository?.cloneStatus ?? 'FAILED',
    analysisStatus: repository?.analysisStatus ?? 'FAILED',
    courseStatus,
    courseId: course?.id ?? null,
    reason,
    done: courseStatus === 'COMPLETED' || courseStatus === 'FAILED',
  };
}
