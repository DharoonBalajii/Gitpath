/**
 * Writes a lesson when someone opens it for the first time. It's written once and then the
 * same for everyone, so the second reader costs nothing.
 */

import { Prisma } from '@prisma/client';
import { AIError, aiProvider, type AIProblem } from '../ai';
import { shareSpent } from '../ai/budget';
import { db } from '../db/client';
import { logger } from '../logger';
import { writeArchitectureLesson } from './architecture';
import { ensureConcepts } from './concepts';
import { basicLogicLesson, writeLogicLesson } from './logic';
import type { LogicContent, WrittenLesson } from './types';

/** After this long, whoever was writing it isn't coming back */
const GIVE_UP_AFTER_MS = 3 * 60_000;

export type WriteResult =
  /** It can be read now */
  | { status: 'ready' }
  /** Someone else is writing it */
  | { status: 'writing' }
  | { status: 'failed'; problem: AIProblem }
  | { status: 'missing' };

/** Safe to call at any time and by several people at once: only one of them writes it. */
export async function writeLesson(lessonId: string, userId: string | null): Promise<WriteResult> {
  const claimed = await db.lesson.updateMany({
    where: {
      id: lessonId,
      OR: [
        { status: { in: ['PENDING', 'FAILED'] } },
        // Written without AI, and now there is some
        ...(aiProvider() ? [{ status: 'PARTIAL' as const }] : []),
        { status: 'GENERATING', writingSince: { lt: new Date(Date.now() - GIVE_UP_AFTER_MS) } },
      ],
    },
    data: { status: 'GENERATING', writingSince: new Date(), generationError: null },
  });

  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    include: { module: { include: { course: { include: { repository: true } } } }, _count: { select: { quizzes: true } } },
  });
  if (!lesson) return { status: 'missing' };
  if (!claimed.count) return { status: lesson.status === 'GENERATING' ? 'writing' : 'ready' };

  const { repository } = lesson.module.course;
  const content = lesson.logic as unknown as LogicContent | null;
  const context = {
    project: repository.source === 'SNIPPET' ? 'code that was pasted in' : repository.fullName,
    userId,
    shareable: !repository.isPrivate,
    difficulty: lesson.difficulty,
  };

  try {
    let written: WrittenLesson;
    if (lesson.kind === 'LOGIC' && content) {
      try {
        written = await writeLogicLesson(content, context);
      } catch (error) {
        // A simpler lesson is better than none. It's written properly once AI is back.
        if (!(error instanceof AIError) || !content.target.patterns.length) throw error;
        written = await basicLogicLesson(content);
      }
    } else {
      const files = await db.sourceFile.findMany({ where: { repositoryId: repository.id, path: { in: lesson.relatedFiles } } });
      const inOrder = lesson.relatedFiles.flatMap((path) => files.find((f) => f.path === path) ?? []);
      written = await writeArchitectureLesson({ title: lesson.title, description: lesson.description, files: inOrder }, context);
    }
    await save(lessonId, written, lesson._count.quizzes > 0);
    await forgetFiles(repository.id);
    return { status: 'ready' };
  } catch (error) {
    const problem = error instanceof AIError ? error.problem : 'failed';
    logger.error('[lesson] Could not write a lesson', { lessonId, problem, error: error instanceof Error ? error.message : String(error) });
    await db.lesson.update({ where: { id: lessonId }, data: { status: 'FAILED', writingSince: null, generationError: problem } });
    return { status: 'failed', problem };
  }
}

/**
 * Writes the next lesson while someone reads this one, so that they don't have to wait.
 * Not when money is running low: then it's kept for lessons that someone really opens.
 */
export async function writeAhead(lessonId: string, userId: string): Promise<void> {
  try {
    if (!aiProvider() || (await shareSpent()) > 0.7) return;
    const waiting = await db.lesson.count({ where: { id: lessonId, status: 'PENDING' } });
    if (waiting) await writeLesson(lessonId, userId);
  } catch (error) {
    logger.warn('[lesson] Could not write ahead', { lessonId, error: String(error) });
  }
}

async function save(lessonId: string, written: WrittenLesson, hasOldQuizzes: boolean): Promise<void> {
  await db.$transaction(async (tx) => {
    await ensureConcepts(tx, written.patterns);
    if (hasOldQuizzes) await tx.quiz.deleteMany({ where: { lessonId } });
    await tx.lesson.update({
      where: { id: lessonId },
      data: {
        status: written.status,
        writingSince: null,
        ...(written.title && { title: written.title }),
        summary: written.summary,
        explanation: written.explanation,
        realWorldAnalogy: written.analogy,
        patterns: written.patterns,
        ...(written.logic && { logic: json(written.logic) }),
        ...(written.flow && { flow: json(written.flow) }),
        codeSnippets: json(written.codeSnippets ?? []),
        architecturalDecisions: json(written.decisions ?? []),
        keyTakeaways: written.takeaways ?? [],
        commonMistakes: written.mistakes ?? [],
        practiceTask: written.task ?? '',
      },
    });
    await tx.quiz.createMany({
      data: written.quizzes.map(({ details, options, ...quiz }, i) => ({ ...quiz, lessonId, order: i + 1, options: json(options), details: json(details) })),
    });
  });
}

/** The project's files are only kept for lessons that aren't written yet. */
async function forgetFiles(repositoryId: string): Promise<void> {
  const unwritten = await db.lesson.findMany({
    where: { kind: 'ARCHITECTURE', status: { not: 'COMPLETED' }, module: { course: { repositoryId } } },
    select: { relatedFiles: true },
  });
  await db.sourceFile.deleteMany({ where: { repositoryId, path: { notIn: unwritten.flatMap((l) => l.relatedFiles) } } });
}

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
