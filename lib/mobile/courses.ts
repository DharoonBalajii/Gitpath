import { db } from '@/lib/db/client';

/** First lesson (in module/lesson order) the user hasn't completed, or null when done. */
export async function nextLessonFor(userId: string, courseId: string) {
  return db.lesson.findFirst({
    where: {
      module: { courseId },
      NOT: { progress: { some: { userId, status: 'COMPLETED' } } },
    },
    orderBy: [{ module: { order: 'asc' } }, { order: 'asc' }],
    select: { id: true, title: true, estimatedMinutes: true },
  });
}
