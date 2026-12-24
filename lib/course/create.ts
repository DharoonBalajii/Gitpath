// Plans a course for a repository that has been downloaded and analysed, and saves it.

import * as fs from 'fs';
import * as path from 'path';
import type { Prisma, Repository } from '@prisma/client';
import { db } from '../db/client';
import type { LogicContent } from '../lessons/types';
import { bundle } from '../logic/code/bundle';
import { findLogic, isOwnCode, type LogicTarget, type SourceText } from '../logic/code/select';
import type { RepositoryGraph } from '../types/index';
import { conceptName } from '../utils/concepts';
import { planCourse, type PlannedCourse, type PlannedLesson } from './outline';

const LOGIC_LESSONS = 12;
export const LOGIC_XP = 20;
const FILES_XP = 15;
/** Files are kept for lessons that are written later, up to this many characters each */
const MAX_STORED = 40_000;
const MAX_READ = 200_000;

/** Fills in a course that has been set up already. */
export async function createCourse(
  courseId: string,
  repository: Repository,
  graph: RepositoryGraph,
  clonePath: string,
): Promise<{ lessons: number; firstLessonId: string | null }> {
  const sources = readSources(clonePath, graph);
  const targets = await findLogic(sources.values(), LOGIC_LESSONS);
  const plan = await planCourse({
    project: { name: repository.fullName, description: repository.description, language: repository.language },
    graph,
    targets,
    files: new Set(sources.keys()),
    userId: repository.userId,
    shareable: !repository.isPrivate,
  });
  await saveCourse(courseId, repository.id, plan, sources);

  const first = await db.lesson.findFirst({
    where: { module: { courseId } },
    orderBy: [{ module: { order: 'asc' } }, { order: 'asc' }],
    select: { id: true },
  });
  return { lessons: plan.modules.reduce((sum, m) => sum + m.lessons.length, 0), firstLessonId: first?.id ?? null };
}

/** The files people wrote themselves, by path */
function readSources(clonePath: string, graph: RepositoryGraph): Map<string, SourceText> {
  const root = path.resolve(clonePath);
  const sources = new Map<string, SourceText>();
  for (const { path: file, sizeBytes } of graph.files) {
    if (!isOwnCode(file) || sizeBytes > MAX_READ) continue;
    const absolute = path.resolve(root, file);
    // Nothing outside the folder, whatever a path says
    if (!absolute.startsWith(root + path.sep)) continue;
    try {
      sources.set(file, { path: file, code: fs.readFileSync(absolute, 'utf-8') });
    } catch {
      // Unreadable, so there's nothing to teach about it
    }
  }
  return sources;
}

async function saveCourse(courseId: string, repositoryId: string, plan: PlannedCourse, sources: Map<string, SourceText>) {
  const lessons = plan.modules.flatMap((m) => m.lessons);
  // A lesson about one function already has its code with it
  const files = new Set(lessons.flatMap((l) => (l.logic ? [] : l.files)));
  const concepts = new Set(lessons.flatMap((l) => l.concepts));
  const xpOf = (lesson: PlannedLesson) => (lesson.logic ? LOGIC_XP : FILES_XP);

  await db.$transaction(
    async (tx) => {
      await tx.sourceFile.deleteMany({ where: { repositoryId } });
      await tx.sourceFile.createMany({
        data: [...files].flatMap((file) => {
          const source = sources.get(file);
          // The database can't store this character, and it turns up in files that aren't really text
          return source ? [{ repositoryId, path: file, content: source.code.slice(0, MAX_STORED).replaceAll('\0', '') }] : [];
        }),
      });
      // People's progress on a concept refers to these
      await tx.concept.createMany({
        data: [...concepts].map((slug) => ({
          slug,
          name: conceptName(slug),
          category: 'general',
          description: conceptName(slug),
          difficulty: 'INTERMEDIATE' as const,
        })),
        skipDuplicates: true,
      });
      for (const [i, module] of plan.modules.entries()) {
        await tx.module.create({
          data: {
            courseId,
            order: i + 1,
            title: module.title,
            description: module.description,
            conceptSlug: module.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
            lessons: { create: module.lessons.map((lesson, j) => toRow(lesson, j + 1, xpOf(lesson), sources)) },
          },
        });
      }
      await tx.course.update({
        where: { id: courseId },
        data: {
          title: plan.title,
          description: plan.description,
          difficulty: plan.difficulty,
          estimatedHours: Math.round((lessons.reduce((sum, l) => sum + l.minutes, 0) / 60) * 10) / 10,
          learningGoals: plan.goals,
          tags: plan.tags,
          totalLessons: lessons.length,
          totalXP: lessons.reduce((sum, l) => sum + xpOf(l), 0),
          generationStatus: 'COMPLETED',
          generationError: null,
          generatedAt: new Date(),
          isPublished: true,
          publishedAt: new Date(),
        },
      });
    },
    { timeout: 30_000 },
  );
}

/** A lesson as an outline: what it will be about, but nothing written yet */
export function toRow(lesson: PlannedLesson, order: number, xpReward: number, sources: Map<string, SourceText>): Prisma.LessonCreateWithoutModuleInput {
  const { logic } = lesson;
  return {
    order,
    title: lesson.title,
    description: lesson.description,
    difficulty: lesson.difficulty,
    estimatedMinutes: lesson.minutes,
    kind: logic ? 'LOGIC' : 'ARCHITECTURE',
    status: 'PENDING',
    patterns: logic?.patterns.map((p) => p.id) ?? [],
    ...(logic && { logic: startContent(logic, sources.get(logic.path)?.code ?? logic.code) as unknown as Prisma.InputJsonValue }),
    relatedFiles: lesson.files,
    conceptsCovered: lesson.concepts,
    xpReward,
    explanation: '',
    codeSnippets: [],
    realWorldAnalogy: '',
    summary: '',
    practiceTask: '',
  };
}

/** What is known about a function before its lesson is written. The whole file is only needed here. */
export function startContent(target: LogicTarget, source: string): LogicContent {
  return { target, bundle: bundle(source, target), steps: [], insight: '', breaks: [], demo: null };
}
