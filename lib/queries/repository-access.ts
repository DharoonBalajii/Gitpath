import type { Prisma } from '@prisma/client';

/**
 * The repositories someone may open: every public one, plus the private ones
 * they imported themselves.
 *
 * Use it in the `where` of whatever looks up a repository, or anything made from
 * one. Somebody else's private repository then comes back as null, and gets the
 * same "not found" as one that doesn't exist.
 */
export function readableBy(userId: string | null | undefined): Prisma.RepositoryWhereInput {
  // Prisma ignores conditions that are undefined, so { userId: undefined } would match everything
  return userId ? { OR: [{ isPrivate: false }, { userId }] } : { isPrivate: false };
}
