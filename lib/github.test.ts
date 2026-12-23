import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPublicRepository } from './github';

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number) => fetchMock.mockResolvedValue(new Response('', { status }));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('GITHUB_TOKEN', 'server-token');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

describe('isPublicRepository', () => {
  it('says yes when anyone can clone it', async () => {
    answer(200);
    expect(await isPublicRepository('owner/repo')).toBe(true);
  });

  // GitHub asks for a password (401) whether the repository is private or doesn't exist
  it.each([401, 403, 404])('says no when GitHub answers %i', async (status) => {
    answer(status);
    expect(await isPublicRepository('owner/repo')).toBe(false);
  });

  it.each([429, 500, 503])('doesn’t guess when GitHub answers %i', async (status) => {
    answer(status);
    await expect(isPublicRepository('owner/repo')).rejects.toThrow();
  });

  it('doesn’t guess when GitHub can’t be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(isPublicRepository('owner/repo')).rejects.toThrow();
  });

  it('never sends the server’s token, which can see repositories the person importing can’t', async () => {
    answer(200);
    await isPublicRepository('owner/repo');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://github.com/owner/repo.git/info/refs?service=git-upload-pack');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(/server-token|authorization/i);
  });

  it('only ever asks GitHub, whatever the name is', async () => {
    answer(404);
    await isPublicRepository('owner@evil.example/repo?x=1#y');
    const { host, pathname } = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(host).toBe('github.com');
    expect(pathname).toBe('/owner%40evil.example/repo%3Fx%3D1%23y.git/info/refs');
  });
});
