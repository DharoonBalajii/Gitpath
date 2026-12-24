import { cache } from 'react';
import { db } from '@/lib/db/client';
import { courseProgress } from '@/lib/utils/course-progress';

/**
 * The repositories this user imported, newest first, with their course and how
 * far they've got. Only ever returns the user's own repositories, and not the
 * code they pasted in, which has a page of its own.
 *
 * Progress comes from finished lessons rather than from enrollments, because
 * finishing a lesson doesn't create an enrollment.
 */
export const getMyRepositories = cache(async (userId: string) => {
  const repositories = await db.repository.findMany({
    where: { userId, source: 'GITHUB' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      fullName: true,
      description: true,
      language: true,
      stars: true,
      courses: {
        take: 1,
        select: {
          id: true,
          title: true,
          generationStatus: true,
          isPublished: true,
          modules: {
            where: { lessons: { some: {} } },
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              lessons: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  title: true,
                  estimatedMinutes: true,
                  xpReward: true,
                  progress: {
                    where: { userId, status: 'COMPLETED' },
                    select: { completedAt: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return repositories.map(({ courses, ...repository }) => ({
    ...repository,
    course: courses[0] ? summarise(courses[0]) : null,
  }));
});

interface CourseRow {
  id: string;
  title: string;
  generationStatus: string;
  isPublished: boolean;
  modules: {
    id: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      estimatedMinutes: number;
      xpReward: number;
      progress: { completedAt: Date | null }[];
    }[];
  }[];
}

function summarise(course: CourseRow) {
  const modules = course.modules.map((module) => ({
    id: module.id,
    title: module.title,
    lessons: module.lessons.map(({ progress, ...lesson }) => ({
      ...lesson,
      done: progress.length > 0,
      completedAt: progress[0]?.completedAt ?? null,
    })),
  }));

  const finishedAt = modules
    .flatMap((m) => m.lessons)
    .map((l) => l.completedAt?.getTime() ?? 0);

  return {
    id: course.id,
    title: course.title,
    status: course.generationStatus,
    /** Published and fully generated, so it can be opened */
    ready: course.isPublished && course.generationStatus === 'COMPLETED',
    modules,
    progress: courseProgress(modules, (lesson) => lesson.done),
    /** Milliseconds, 0 if no lesson is finished */
    lastFinished: Math.max(0, ...finishedAt),
  };
}

export type MyRepository = Awaited<ReturnType<typeof getMyRepositories>>[number];
export type MyCourse = NonNullable<MyRepository['course']>;
