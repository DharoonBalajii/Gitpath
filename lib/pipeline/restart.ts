// Importing a repository again after it failed, or after the server stopped halfway.

import type { Repository } from '@prisma/client';
import { db } from '../db/client';

/** An import takes a minute or two. After this long, nobody is working on it anymore. */
const GIVE_UP_AFTER_MS = 15 * 60_000;

export async function canRestart(repository: Repository): Promise<boolean> {
  const course = await db.course.findFirst({
    where: { repositoryId: repository.id },
    orderBy: { createdAt: 'desc' },
    select: { generationStatus: true, updatedAt: true },
  });
  if (course?.generationStatus === 'COMPLETED') return false;
  if ([repository.cloneStatus, repository.analysisStatus, course?.generationStatus].includes('FAILED')) return true;
  const lastSign = Math.max(repository.updatedAt.getTime(), course?.updatedAt.getTime() ?? 0);
  return Date.now() - lastSign > GIVE_UP_AFTER_MS;
}

/** False if somebody else was a moment earlier. Then the import has already been started. */
export async function claimRestart({ id, updatedAt }: Repository): Promise<boolean> {
  const { count } = await db.repository.updateMany({
    where: { id, updatedAt },
    data: { cloneStatus: 'PENDING', analysisStatus: 'PENDING' },
  });
  if (!count) return false;
  // Or people would be told that it has failed, before it has even begun
  await db.course.deleteMany({ where: { repositoryId: id, generationStatus: { not: 'COMPLETED' } } });
  return true;
}
