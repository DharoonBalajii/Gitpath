/**
 * Code that people paste in. Everyone has one course for it that nobody else can open, with a
 * module for each time they pasted something.
 */

import type { Prisma } from '@prisma/client';
import { db } from '../db/client';
import type { LogicTarget } from '../logic/code/select';
import { LOGIC_XP, toRow } from './create';
import { logicLesson } from './outline';

export interface Place {
  courseId: string;
  lessonId: string;
}

const own = (userId: string): Prisma.CourseWhereInput => ({ repository: { userId, source: 'SNIPPET' } });

/** Plans a lesson for each function. They are written when they're opened, like any other. */
export async function addSnippet(userId: string, code: string, targets: LogicTarget[]): Promise<Place> {
  const [first] = targets;
  const earlier = await db.lesson.findFirst({
    where: { module: { course: own(userId) }, logic: { path: ['target', 'code'], equals: first!.code } },
    select: { id: true, module: { select: { courseId: true } } },
  });
  // The same code again would be the same lesson, but paid for twice
  if (earlier) return { courseId: earlier.module.courseId, lessonId: earlier.id };

  return db.$transaction(async (tx) => {
    // One at a time for each person, so that two pastes at once don't both start the course
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId} FOR UPDATE`;
    const course = (await tx.course.findFirst({ where: own(userId), select: { id: true } })) ?? (await startCourse(tx, userId));
    const last = await tx.module.aggregate({ where: { courseId: course.id }, _max: { order: true } });
    const sources = new Map(targets.map(({ path }) => [path, { path, code }]));
    const paste = await tx.module.create({
      data: {
        courseId: course.id,
        order: (last._max.order ?? 0) + 1,
        title: nameAll(targets),
        description: '',
        conceptSlug: 'pasted-code',
        lessons: { create: targets.map((target, i) => toRow({ ...logicLesson(target), files: [] }, i + 1, LOGIC_XP, sources)) },
      },
      select: { lessons: { orderBy: { order: 'asc' }, take: 1, select: { id: true } } },
    });
    await tx.course.update({
      where: { id: course.id },
      data: { totalLessons: { increment: targets.length }, totalXP: { increment: targets.length * LOGIC_XP } },
    });
    return { courseId: course.id, lessonId: paste.lessons[0]!.id };
  });
}

/** False if there is no such paste of theirs. What they earned with it stays. */
export async function deleteSnippet(userId: string, moduleId: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const paste = await tx.module.findFirst({
      where: { id: moduleId, course: own(userId) },
      select: { courseId: true, lessons: { select: { xpReward: true } } },
    });
    if (!paste) return false;
    await tx.module.delete({ where: { id: moduleId } });
    await tx.course.update({
      where: { id: paste.courseId },
      data: {
        totalLessons: { decrement: paste.lessons.length },
        totalXP: { decrement: paste.lessons.reduce((sum, l) => sum + l.xpReward, 0) },
      },
    });
    return true;
  });
}

/** Newest first */
export async function snippetsOf(userId: string) {
  const modules = await db.module.findMany({
    where: { course: own(userId) },
    orderBy: { order: 'desc' },
    select: {
      id: true,
      title: true,
      courseId: true,
      createdAt: true,
      lessons: {
        orderBy: { order: 'asc' },
        select: { id: true, title: true, patterns: true, progress: { where: { userId, status: 'COMPLETED' }, select: { id: true } } },
      },
    },
  });
  return modules.map(({ lessons, ...module }) => ({
    ...module,
    lessons: lessons.map(({ progress, ...lesson }) => ({ ...lesson, done: progress.length > 0 })),
  }));
}

async function startCourse(tx: Prisma.TransactionClient, userId: string): Promise<{ id: string }> {
  const title = 'Code you pasted in';
  const { courses } = await tx.repository.create({
    data: {
      source: 'SNIPPET',
      userId,
      isPrivate: true,
      owner: '',
      name: title,
      // Has to be unique. With the space in it, it can't be the name of a project on GitHub.
      fullName: `pasted code/${userId}`,
      githubUrl: '',
      cloneStatus: 'CLONED',
      analysisStatus: 'ANALYZED',
      courses: {
        create: {
          title,
          description: 'Only you can see these lessons.',
          difficulty: 'BEGINNER',
          estimatedHours: 0,
          generationStatus: 'COMPLETED',
          generatedAt: new Date(),
          isPublished: true,
        },
      },
    },
    select: { courses: { select: { id: true } } },
  });
  return courses[0]!;
}

function nameAll(targets: LogicTarget[]): string {
  const names = targets.map((t) => t.name).filter(Boolean);
  if (!names.length) return 'A script';
  return names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} more`;
}
