/**
 * Turns a repository into a course: get the code, read it, plan the lessons.
 *
 * One run does all of it on one machine. That way any number of workers can take imports from
 * the queue without having to share a disk. The lessons themselves are written when someone
 * opens them, except for the first, because that's where everyone starts.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { Prisma, Repository } from '@prisma/client';
import { AIError } from '../ai';
import { analyzeRepository } from '../analyzer/index';
import { createCourse } from '../course/create';
import { db } from '../db/client';
import { writeLesson } from '../lessons/write';
import { logger } from '../logger';
import type { RepositoryGraph } from '../types/index';
import { downloadRepository } from './download';

const CLONE_BASE_DIR = process.env.CLONE_BASE_DIR ?? '/tmp/gitpath/repos';

/** Never throws. How it went is saved with the repository, which is where people look for it. */
export async function importRepository(repositoryId: string): Promise<void> {
  const clonePath = path.join(CLONE_BASE_DIR, repositoryId);
  try {
    const repository = await db.repository.findUniqueOrThrow({ where: { id: repositoryId } });
    if (await db.course.count({ where: { repositoryId, generationStatus: 'COMPLETED' } })) return;

    await getCode(repository, clonePath);
    const graph = await readCode(repositoryId, clonePath);
    const lessonId = await planLessons(repository, graph, clonePath);
    logger.info('[import] Course ready', { repositoryId });
    if (lessonId) await writeLesson(lessonId, repository.userId);
  } catch (error) {
    logger.error('[import] Failed', { repositoryId, error: messageOf(error) });
  } finally {
    // What the lessons need is in the database by now
    fs.rmSync(clonePath, { recursive: true, force: true });
    await db.repository.updateMany({ where: { id: repositoryId }, data: { clonePath: null } }).catch(() => {});
  }
}

async function getCode({ id, fullName }: Repository, clonePath: string): Promise<void> {
  await db.repository.update({ where: { id }, data: { cloneStatus: 'CLONING', analysisStatus: 'PENDING' } });
  try {
    await downloadRepository(fullName, clonePath);
    await db.repository.update({ where: { id }, data: { cloneStatus: 'CLONED', clonedAt: new Date(), clonePath } });
  } catch (error) {
    await db.repository.update({ where: { id }, data: { cloneStatus: 'FAILED' } });
    throw new Error(`Getting the code failed: ${messageOf(error)}`);
  }
}

async function readCode(repositoryId: string, clonePath: string): Promise<RepositoryGraph> {
  await db.repository.update({ where: { id: repositoryId }, data: { analysisStatus: 'ANALYZING' } });
  try {
    const { graph, ...facts } = await analyzeRepository(clonePath);
    const row = {
      folders: json(graph.folders),
      files: json(graph.files),
      dependencies: json(graph.dependencies),
      components: json(graph.components),
      apiRoutes: json(graph.apiRoutes),
      dbSchema: graph.dbSchema ? json(graph.dbSchema) : undefined,
      envVars: json(graph.envVars),
      importGraph: json(graph.importGraph),
      conceptTags: graph.conceptTags,
      architectureType: graph.architectureType,
      complexity: graph.complexity,
    };
    await db.repositoryGraph.upsert({
      where: { repositoryId },
      create: { repositoryId, ...row },
      update: { ...row, version: { increment: 1 } },
    });
    await db.repository.update({
      where: { id: repositoryId },
      data: { ...facts, analysisStatus: 'ANALYZED', analyzedAt: new Date() },
    });
    return graph;
  } catch (error) {
    await db.repository.update({ where: { id: repositoryId }, data: { analysisStatus: 'FAILED' } });
    throw new Error(`Reading the code failed: ${messageOf(error)}`);
  }
}

/** Gives back the lesson that comes first. */
async function planLessons(repository: Repository, graph: RepositoryGraph, clonePath: string): Promise<string | null> {
  const repositoryId = repository.id;
  // Left over from an earlier try. Nobody can have started a course that wasn't finished.
  await db.course.deleteMany({ where: { repositoryId, generationStatus: { not: 'COMPLETED' } } });
  const course = await db.course.create({
    data: {
      repositoryId,
      title: repository.name,
      description: repository.description ?? '',
      difficulty: 'BEGINNER',
      estimatedHours: 0,
      language: repository.language,
      generationStatus: 'GENERATING',
    },
  });
  const job = await db.aIJob.create({
    data: { repositoryId, type: 'GENERATE_COURSE', status: 'PROCESSING', startedAt: new Date() },
  });

  try {
    const { firstLessonId, lessons } = await createCourse(course.id, repository, graph, clonePath);
    await db.aIJob.update({ where: { id: job.id }, data: { status: 'COMPLETED', completedAt: new Date(), resultSummary: { lessons } } });
    return firstLessonId;
  } catch (error) {
    await db.course.update({ where: { id: course.id }, data: { generationStatus: 'FAILED', generationError: reasonFor(error) } });
    await db.aIJob.update({ where: { id: job.id }, data: { status: 'FAILED', completedAt: new Date(), errorMessage: messageOf(error) } });
    throw new Error(`Planning the course failed: ${messageOf(error)}`);
  }
}

/** Shown to whoever imported it, so it says what they can do rather than what broke. */
function reasonFor(error: unknown): string {
  if (error instanceof AIError) {
    if (error.problem === 'budget') return 'Today’s AI budget is used up. Import it again tomorrow.';
    if (error.problem === 'busy') return 'The AI is busy right now. Import it again in a few minutes.';
    // Without AI a course can still be made, but only from logic that is recognised
    if (error.problem === 'off') return 'We didn’t find any logic to teach in this project, and there’s no AI set up to explain the rest.';
  }
  return 'Something went wrong while planning the lessons. Import it again to retry.';
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
