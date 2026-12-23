import { afterEach, expect, it, vi } from 'vitest';
import { runPipelineInline } from './inline';

const clone = vi.hoisted(() => vi.fn());
vi.mock('fs');
vi.mock('simple-git', () => ({ default: () => ({ clone }) }));
vi.mock('../db/client', () => ({ db: { repository: { update: vi.fn() } } }));
vi.mock('../analyzer/index', () => ({ analyzeRepository: vi.fn() }));
vi.mock('../ai/generator', () => ({ generateCourse: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('clones without the server’s token', async () => {
  vi.stubEnv('GITHUB_TOKEN', 'server-token');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  clone.mockRejectedValue(new Error('The test ends here'));

  await runPipelineInline({ repositoryId: 'repo-id', githubUrl: 'https://github.com/owner/repo.git' });

  expect(clone).toHaveBeenCalledOnce();
  expect(clone.mock.calls[0]?.[0]).toBe('https://github.com/owner/repo.git');
});
