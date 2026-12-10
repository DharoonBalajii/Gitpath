// GET /api/mobile/review — questions the user got wrong and hasn't fixed yet, for practice.
// Answers go through POST /api/quiz/:id/attempt as usual, so the first correct answer still earns XP.
// The correct answer is not sent: the attempt response reveals it after grading.
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { fail } from '@/lib/mobile/session';
import { mistakesWhere } from '@/lib/mobile/activity';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

const LIMIT = 15;

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const where = mistakesWhere(userId);
  const [total, quizzes] = await Promise.all([
    db.quiz.count({ where }),
    db.quiz.findMany({
      where,
      take: LIMIT,
      orderBy: [{ lessonId: 'asc' }, { id: 'asc' }],
      select: {
        id: true, type: true, question: true, options: true, codeContext: true, difficulty: true, xpReward: true,
        lesson: { select: { id: true, title: true, module: { select: { course: { select: { id: true, title: true } } } } } },
      },
    }),
  ]);

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      total,
      quizzes: quizzes.map(({ lesson, ...q }) => ({
        ...q,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        courseId: lesson.module.course.id,
        courseTitle: lesson.module.course.title,
      })),
    },
  });
}
