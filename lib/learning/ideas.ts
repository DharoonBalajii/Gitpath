// What someone knows, and where the ideas are in their own code. Read from the database.

import type { Prisma } from '@prisma/client';
import { db } from '../db/client';
import type { LogicContent } from '../lessons/types';
import { nameOf } from '../logic/code/name';
import { isPatternId, PATTERNS, type PatternId } from '../logic/patterns/catalogue';
import { scoreOf } from './mastery';
import type { Idea, Solved } from './recommend';
import type { Level } from './types';

export interface KnownIdea extends Idea {
  level: Level;
  /** Lessons about functions in their own code, in the order of the course */
  lessons: { id: string; courseId: string; title: string; functionName: string; done: boolean }[];
}

/** Every idea in the library, whether or not they have met it */
export async function ideasOf(userId: string): Promise<Map<PatternId, KnownIdea>> {
  const [mastery, missed, lessons] = await Promise.all([
    db.conceptMastery.findMany({ where: { userId, conceptSlug: { in: PATTERNS.map((p) => p.id) } } }),
    db.reviewItem.findMany({ where: { userId, box: 0, pattern: { not: null } }, select: { pattern: true }, distinct: ['pattern'] }),
    db.lesson.findMany({
      where: { kind: 'LOGIC', module: { course: inTheirCourses(userId) } },
      orderBy: [{ module: { course: { createdAt: 'desc' } } }, { module: { order: 'asc' } }, { order: 'asc' }],
      select: {
        id: true,
        title: true,
        patterns: true,
        logic: true,
        module: { select: { courseId: true } },
        progress: { where: { userId, status: 'COMPLETED' }, select: { id: true } },
      },
    }),
  ]);

  const ideas = new Map<PatternId, KnownIdea>(
    PATTERNS.map(({ id }) => {
      const known = mastery.find((m) => m.conceptSlug === id);
      return [id, { id, score: scoreOf(known), level: (known?.level ?? 0) as Level, usedIn: null, missed: missed.some((m) => m.pattern === id), lessons: [] }];
    }),
  );
  for (const { id, title, patterns, logic, module, progress } of lessons) {
    const content = logic as unknown as LogicContent | null;
    const functionName = content ? nameOf(content.target) : '';
    for (const pattern of patterns.filter(isPatternId)) {
      const idea = ideas.get(pattern)!;
      idea.usedIn ??= functionName || null;
      idea.lessons.push({ id, courseId: module.courseId, title, functionName, done: progress.length > 0 });
    }
  }
  return ideas;
}

/** Courses about projects they imported, and any others they have started */
function inTheirCourses(userId: string): Prisma.CourseWhereInput {
  return {
    OR: [
      { repository: { userId } },
      // Somebody else's project can have become private since
      { repository: { isPrivate: false }, modules: { some: { lessons: { some: { progress: { some: { userId } } } } } } },
    ],
  };
}

export async function solvedProblems(userId: string): Promise<Solved> {
  const rows = await db.problemProgress.findMany({ where: { userId }, select: { number: true, status: true } });
  return new Map(rows.map((r) => [r.number, r.status]));
}
