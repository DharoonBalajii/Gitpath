import { afterEach, expect, it, vi } from 'vitest';
import { analyzeRepository } from '../analyzer/index';
import { downloadRepository } from './download';
import { importRepository } from './import';

const update = vi.hoisted(() => vi.fn());
vi.mock('fs');
vi.mock('./download', () => ({ downloadRepository: vi.fn() }));
vi.mock('../db/client', () => ({
  db: {
    repository: {
      findUniqueOrThrow: async () => ({ id: 'repo-id', fullName: 'owner/repo' }),
      update,
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    course: { count: async () => 0 },
  },
}));
vi.mock('../logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock('../analyzer/index', () => ({ analyzeRepository: vi.fn() }));
vi.mock('../course/create', () => ({ createCourse: vi.fn() }));
vi.mock('../lessons/write', () => ({ writeLesson: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

it('says so when the code can’t be fetched', async () => {
  vi.mocked(downloadRepository).mockRejectedValueOnce(new Error('GitHub answered 404'));
  await importRepository('repo-id');
  expect(update).toHaveBeenLastCalledWith({ where: { id: 'repo-id' }, data: { cloneStatus: 'FAILED' } });
  expect(analyzeRepository).not.toHaveBeenCalled();
});

it('says so when the code can’t be read', async () => {
  vi.mocked(analyzeRepository).mockRejectedValueOnce(new Error('Out of memory'));
  await importRepository('repo-id');
  expect(downloadRepository).toHaveBeenCalledWith('owner/repo', expect.stringContaining('repo-id'));
  expect(update).toHaveBeenLastCalledWith({ where: { id: 'repo-id' }, data: { analysisStatus: 'FAILED' } });
});
