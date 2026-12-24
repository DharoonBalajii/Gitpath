// Deleting accounts: "Delete now" on the profile page, and the daily job that
// carries out "Delete in 30 days".
//
// Relative imports, here and in the cron route: the tests load both, and vitest
// doesn't know the @/ alias.

import * as fs from 'fs';
import { Prisma } from '@prisma/client';
import { db } from '../db/client';
import { logger } from '../logger';

const CLONE_BASE_DIR = process.env.CLONE_BASE_DIR ?? '/tmp/gitpath/repos';
const DAY_MS = 24 * 60 * 60 * 1000;

/** How long people can change their mind about a scheduled deletion */
export const DELETION_GRACE_DAYS = 30;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Removes any clones of the person's repositories still on disk. A failure here doesn't stop the deletion. */
async function removeClones(userId: string): Promise<void> {
  try {
    const repos = await db.repository.findMany({
      where: { userId },
      select: { id: true, clonePath: true },
    });
    for (const repo of repos) {
      const clonePath = repo.clonePath ?? `${CLONE_BASE_DIR}/${repo.id}`;
      if (fs.existsSync(clonePath)) {
        fs.rmSync(clonePath, { recursive: true, force: true });
      }
    }
  } catch (error) {
    logger.warn('[account-deletion] Could not remove every clone', { userId, error: messageOf(error) });
  }
}

/**
 * Deletes one account for good. If it throws, nothing in the database has changed.
 *
 * With `requestedBy`, the account only goes if its deletion was requested by then
 * and hasn't been cancelled since; otherwise it throws Prisma's "not found".
 */
export async function deleteAccount(userId: string, requestedBy?: Date): Promise<void> {
  // First, because once the account is gone nothing says which clones were theirs
  await removeClones(userId);

  await db.$transaction([
    // Code they pasted in was only ever for them. Cascades to its lessons.
    db.repository.deleteMany({ where: { userId, source: 'SNIPPET' } }),
    // How much AI they used on each day. Not linked to the user either.
    db.aISpend.deleteMany({ where: { key: { endsWith: `/${userId}` } } }),
    // Courses are educational content, not personal data: they stay, without an owner
    db.repository.updateMany({ where: { userId }, data: { userId: null } }),
    // Not linked to the user in the schema, so the cascade below doesn't reach them
    db.tutorSession.deleteMany({ where: { userId } }),
    // Cascades to: accounts, sessions, enrollments, userProgress, quizAttempts,
    // userBadges, conceptMastery, tutorMessages
    db.user.delete({
      where: { id: userId, ...(requestedBy && { deletionRequestedAt: { lte: requestedBy } }) },
    }),
  ]);
}

/**
 * Deletes every account whose notice period is over. If one fails, the others
 * still go, and that one is tried again on the next run.
 */
export async function deleteDueAccounts(): Promise<{ deleted: number; failed: number }> {
  const requestedBy = new Date(Date.now() - DELETION_GRACE_DAYS * DAY_MS);
  const due = await db.user.findMany({
    where: { deletionRequestedAt: { lte: requestedBy } },
    orderBy: { deletionRequestedAt: 'asc' },
    select: { id: true },
  });

  let deleted = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      await deleteAccount(id, requestedBy);
      deleted += 1;
    } catch (error) {
      // Cancelled, or already deleted by the person, since the list was read
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') continue;
      failed += 1;
      logger.error('[account-deletion] Could not delete an account', { userId: id, error: messageOf(error) });
    }
  }

  logger.info('[account-deletion] Daily run finished', { deleted, failed });
  return { deleted, failed };
}
