import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { create, WriteEntry } from 'tar';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { downloadRepository } from './download';

let base: string;
let folder: string;
beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'gitpath-download-'));
  folder = path.join(base, 'repo');
});
afterEach(() => {
  fs.rmSync(base, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Has GitHub answer with an archive of these files, the way it packs them: inside one folder */
function onGitHub(entries: WriteEntry[]) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(create({ gzip: true, preservePaths: true }, entries)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
const file = (name: string, text: string) => new WriteEntry({ path: `repo-main/${name}` }, text);

const inFolder = () =>
  fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .sort();

it('puts the files where they are in the repository', async () => {
  const fetch = onGitHub([file('README.md', '# Hi'), file('src/index.ts', 'export {};')]);
  await downloadRepository('owner/repo', folder);
  expect(inFolder()).toEqual(['README.md', 'src/index.ts']);
  expect(fs.readFileSync(path.join(folder, 'src/index.ts'), 'utf-8')).toBe('export {};');
  expect(fetch.mock.calls[0]?.[0]).toBe('https://codeload.github.com/owner/repo/tar.gz/HEAD');
});

it('doesn’t send the server’s token, which can read more than the person importing', async () => {
  vi.stubEnv('GITHUB_TOKEN', 'server-token');
  const fetch = onGitHub([file('a.ts', '')]);
  await downloadRepository('owner/repo', folder);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain('server-token');
  expect(fetch.mock.calls[0]?.[1]?.headers).toBeUndefined();
});

it('leaves out links, which could point at the server’s own files', async () => {
  onGitHub([
    new WriteEntry({ path: 'repo-main/env.ts', type: 'SymbolicLink', linkpath: '/etc/hosts' }),
    new WriteEntry({ path: 'repo-main/hard.ts', type: 'Link', linkpath: 'repo-main/a.ts' }),
    file('a.ts', 'mine'),
  ]);
  await downloadRepository('owner/repo', folder);
  expect(inFolder()).toEqual(['a.ts']);
});

it('writes nothing outside the folder', async () => {
  onGitHub([new WriteEntry({ path: 'repo-main/../../outside.ts' }, 'x'), new WriteEntry({ path: '/repo-main/inside.ts' }, 'y'), file('a.ts', '')]);
  await downloadRepository('owner/repo', folder);
  expect(fs.readdirSync(base)).toEqual(['repo']);
  expect(fs.existsSync(path.join(base, '..', 'outside.ts'))).toBe(false);
  expect(inFolder()).toContain('a.ts');
});

it('leaves out big files and installed packages', async () => {
  onGitHub([
    file('data.json', 'x'.repeat(1_000_001)),
    file('node_modules/left-pad/index.js', ''),
    file('packages/web/node_modules/left-pad/index.js', ''),
    file('my_node_modules/kept.js', ''),
  ]);
  await downloadRepository('owner/repo', folder);
  expect(inFolder()).toEqual(['my_node_modules/kept.js']);
});

it('replaces what an earlier try left behind', async () => {
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'old.ts'), '');
  onGitHub([file('new.ts', '')]);
  await downloadRepository('owner/repo', folder);
  expect(inFolder()).toEqual(['new.ts']);
});

it('fails when GitHub has nothing to give, or stops halfway', async () => {
  vi.stubGlobal('fetch', async () => new Response('404: Not Found', { status: 404 }));
  await expect(downloadRepository('owner/repo', folder)).rejects.toThrow('GitHub answered 404');

  const whole = new Uint8Array(await new Response(create({ gzip: true }, [file('a.ts', Math.random().toString().repeat(5000))])).arrayBuffer());
  vi.stubGlobal('fetch', async () => new Response(whole.slice(0, whole.length / 2)));
  await expect(downloadRepository('owner/repo', folder)).rejects.toThrow();
});
