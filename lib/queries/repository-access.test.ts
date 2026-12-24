import { describe, expect, it } from 'vitest';
import { readableBy } from './repository-access';

interface Repo {
  isPrivate: boolean;
  userId: string | null;
}

/** Applies the filter the way Prisma does, which includes ignoring conditions that are undefined. */
function canOpen(userId: string | null | undefined, repo: Repo): boolean {
  const matches = ({ OR, ...conditions }: { OR?: object[] }): boolean =>
    (!OR || OR.some(matches)) &&
    Object.entries(conditions).every(([field, value]) => value === undefined || repo[field as keyof Repo] === value);
  return matches(readableBy(userId) as { OR?: object[] });
}

const privateRepo: Repo = { isPrivate: true, userId: 'owner' };
const publicRepo: Repo = { isPrivate: false, userId: 'owner' };

describe('readableBy', () => {
  it('opens a private repository for the person who imported it', () => {
    expect(canOpen('owner', privateRepo)).toBe(true);
  });

  it('keeps everybody else out of it', () => {
    expect(canOpen('someone-else', privateRepo)).toBe(false);
  });

  it('opens a public repository for everybody', () => {
    expect(canOpen('owner', publicRepo)).toBe(true);
    expect(canOpen('someone-else', publicRepo)).toBe(true);
    expect(canOpen('someone-else', { ...publicRepo, userId: null })).toBe(true);
  });

  it('opens a private repository without an owner for nobody', () => {
    const ownerless: Repo = { isPrivate: true, userId: null };
    for (const userId of ['owner', '', null, undefined]) expect(canOpen(userId, ownerless)).toBe(false);
  });

  it.each([undefined, null, ''])('opens only public ones when nobody is signed in (%o)', (nobody) => {
    expect(canOpen(nobody, privateRepo)).toBe(false);
    expect(canOpen(nobody, publicRepo)).toBe(true);
  });
});
