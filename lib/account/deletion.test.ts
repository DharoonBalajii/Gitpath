import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../app/api/cron/delete-accounts/route';
import { deleteDueAccounts } from './deletion';

interface User { id: string; deletionRequestedAt: Date | null }
interface Repo { id: string; userId: string | null; clonePath: string | null; source: 'GITHUB' | 'SNIPPET' }
interface Where { id?: string; userId?: string; source?: Repo['source']; deletionRequestedAt?: { lte: Date } }

// An in-memory stand-in for the four tables that deletion touches. Its writes wait
// for $transaction, which undoes them all if one fails.
const fake = vi.hoisted(() => {
  const state = { users: [] as User[], repos: [] as Repo[], tutorSessions: [] as { userId: string }[], spend: [] as string[] };
  /** Runs just before a person is deleted, so a test can make that fail or change something mid-run */
  const hooks = { beforeDelete: (_id: string) => {} };

  const requestedBy = (user: User, limit?: { lte: Date }) =>
    !limit || (user.deletionRequestedAt !== null && user.deletionRequestedAt <= limit.lte);

  const db = {
    user: {
      findMany: async ({ where }: { where: Where }) =>
        state.users.filter((u) => requestedBy(u, where.deletionRequestedAt)).map(({ id }) => ({ id })),
      delete: ({ where }: { where: Where }) => () => {
        hooks.beforeDelete(where.id!);
        const found = state.users.find((u) => u.id === where.id && requestedBy(u, where.deletionRequestedAt));
        if (!found) throw new Prisma.PrismaClientKnownRequestError('Not found', { code: 'P2025', clientVersion: 'test' });
        state.users = state.users.filter((u) => u !== found);
      },
    },
    repository: {
      findMany: async ({ where }: { where: Where }) => state.repos.filter((r) => r.userId === where.userId),
      deleteMany: ({ where }: { where: Where }) => () => {
        state.repos = state.repos.filter((r) => r.userId !== where.userId || r.source !== where.source);
      },
      updateMany: ({ where, data }: { where: Where; data: Partial<Repo> }) => () => {
        state.repos = state.repos.map((r) => (r.userId === where.userId ? { ...r, ...data } : r));
      },
    },
    aISpend: {
      deleteMany: ({ where }: { where: { key: { endsWith: string } } }) => () => {
        state.spend = state.spend.filter((key) => !key.endsWith(where.key.endsWith));
      },
    },
    tutorSession: {
      deleteMany: ({ where }: { where: Where }) => () => {
        state.tutorSessions = state.tutorSessions.filter((t) => t.userId !== where.userId);
      },
    },
    $transaction: async (writes: (() => void)[]) => {
      const before = { ...state };
      try {
        writes.forEach((write) => write());
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  return { state, hooks, db };
});

vi.mock('../db/client', () => ({ db: fake.db }));

const NOW = new Date('2026-12-23T03:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

/** Adds a person with one repository, named after them, some pasted code, and one tutor session */
function addPerson(id: string, deletionRequestedAt: Date | null, clonePath: string | null = null) {
  fake.state.users.push({ id, deletionRequestedAt });
  fake.state.repos.push({ id: `${id}-repo`, userId: id, clonePath, source: 'GITHUB' });
  fake.state.repos.push({ id: `${id}-pasted`, userId: id, clonePath: null, source: 'SNIPPET' });
  fake.state.tutorSessions.push({ userId: id });
  fake.state.spend.push('2026-12-23', `2026-12-23/${id}`);
}
const people = () => fake.state.users.map((u) => u.id);
const ownerOf = (repoId: string) => fake.state.repos.find((r) => r.id === repoId)?.userId;
const failFor = (id: string) => {
  fake.hooks.beforeDelete = (current) => {
    if (current === id) throw new Error('Database went away');
  };
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  fake.state.users = [];
  fake.state.repos = [];
  fake.state.tutorSessions = [];
  fake.state.spend = [];
  fake.hooks.beforeDelete = () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('deleteDueAccounts', () => {
  it('deletes an account once its 30 days are up', async () => {
    addPerson('just-due', daysAgo(30));
    addPerson('overdue', daysAgo(45));
    expect(await deleteDueAccounts()).toEqual({ deleted: 2, failed: 0 });
    expect(people()).toEqual([]);
  });

  it('keeps an account at 29 days', async () => {
    addPerson('waiting', daysAgo(29));
    expect(await deleteDueAccounts()).toEqual({ deleted: 0, failed: 0 });
    expect(people()).toEqual(['waiting']);
    expect(ownerOf('waiting-repo')).toBe('waiting');
  });

  it('keeps an account whose request was cancelled', async () => {
    addPerson('cancelled', null);
    expect(await deleteDueAccounts()).toEqual({ deleted: 0, failed: 0 });
    expect(people()).toEqual(['cancelled']);
  });

  it('keeps an account that is cancelled while the job is running', async () => {
    addPerson('first', daysAgo(32));
    addPerson('second', daysAgo(31));
    fake.hooks.beforeDelete = (id) => {
      if (id === 'first') fake.state.users.find((u) => u.id === 'second')!.deletionRequestedAt = null;
    };
    expect(await deleteDueAccounts()).toEqual({ deleted: 1, failed: 0 });
    expect(people()).toEqual(['second']);
    expect(ownerOf('second-repo')).toBe('second');
  });

  it('carries on when one account fails, and leaves that one whole', async () => {
    addPerson('before', daysAgo(33));
    addPerson('broken', daysAgo(32));
    addPerson('after', daysAgo(31));
    failFor('broken');
    expect(await deleteDueAccounts()).toEqual({ deleted: 2, failed: 1 });
    expect(people()).toEqual(['broken']);
    expect(ownerOf('broken-repo')).toBe('broken');
  });

  it('removes the tutor sessions, which the database doesn’t do by itself', async () => {
    addPerson('due', daysAgo(31));
    addPerson('staying', null);
    await deleteDueAccounts();
    expect(fake.state.tutorSessions).toEqual([{ userId: 'staying' }]);
  });

  it('deletes the code they pasted in, and how much AI they used', async () => {
    addPerson('due', daysAgo(31));
    addPerson('staying', null);
    await deleteDueAccounts();
    expect(fake.state.repos.map((r) => r.id)).toEqual(['due-repo', 'staying-repo', 'staying-pasted']);
    expect(fake.state.spend).toEqual(['2026-12-23', '2026-12-23', '2026-12-23/staying']);
  });

  it('keeps the repositories without an owner, and removes only that person’s clones', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitpath-deletion-'));
    const clone = (name: string) => {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, 'README.md'), name);
      return path.join(dir, name);
    };
    try {
      addPerson('due', daysAgo(31), clone('due'));
      addPerson('staying', null, clone('staying'));
      await deleteDueAccounts();
      expect(ownerOf('due-repo')).toBeNull();
      expect(ownerOf('staying-repo')).toBe('staying');
      expect(fs.readdirSync(dir)).toEqual(['staying']);
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });
});

describe('GET /api/cron/delete-accounts', () => {
  const call = (authorization?: string) =>
    GET(new Request('http://localhost/api/cron/delete-accounts', { headers: authorization ? { authorization } : {} }));

  it.each([
    ['unset', undefined, 'Bearer undefined'],
    ['unset', undefined, undefined],
    ['empty', '', 'Bearer '],
  ])('refuses to run while the secret is %s', async (_state, secret, authorization) => {
    vi.stubEnv('CRON_SECRET', secret);
    addPerson('due', daysAgo(31));
    expect((await call(authorization)).status).toBe(503);
    expect(people()).toEqual(['due']);
  });

  it.each([undefined, 'Bearer wrong', 'Bearer ', 'right', 'Bearer right2'])('refuses %s', async (authorization) => {
    vi.stubEnv('CRON_SECRET', 'right');
    addPerson('due', daysAgo(31));
    expect((await call(authorization)).status).toBe(401);
    expect(people()).toEqual(['due']);
  });

  it('runs with the right secret', async () => {
    vi.stubEnv('CRON_SECRET', 'right');
    addPerson('due', daysAgo(31));
    addPerson('waiting', daysAgo(29));
    const response = await call('Bearer right');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 1, failed: 0 });
    expect(people()).toEqual(['waiting']);
  });

  it('answers with an error status when an account could not be deleted', async () => {
    vi.stubEnv('CRON_SECRET', 'right');
    addPerson('broken', daysAgo(32));
    addPerson('due', daysAgo(31));
    failFor('broken');
    const response = await call('Bearer right');
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ deleted: 1, failed: 1 });
  });
});
