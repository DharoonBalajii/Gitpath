/**
 * Gets the files of a public repository, as the archive that GitHub makes of every project.
 * Unlike cloning, that works without git, and leaves out links and files that are too big on the way.
 */

import * as fs from 'fs';
import { extract } from 'tar';

const TIMEOUT_MS = 2 * 60_000;
/** Bigger files are data, pictures or generated code, which there's nothing to teach about */
const MAX_FILE = 1_000_000;
/** All files together. Of a bigger project we read a part, so that one import can't fill up a small server. */
const MAX_TOTAL = 200_000_000;
const MAX_FILES = 20_000;
/** Other people's code that somebody added to their repository */
const INSTALLED = /(^|\/)node_modules\//;

/** Puts the files in this folder, which gets replaced if it exists. */
export async function downloadRepository(fullName: string, folder: string): Promise<void> {
  // Without GITHUB_TOKEN: it can read repositories that the person importing one can't
  const response = await fetch(`https://codeload.github.com/${fullName}/tar.gz/HEAD`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!response.ok || !response.body) throw new Error(`GitHub answered ${response.status}`);

  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  let files = 0;
  let total = 0;
  await extract({
    input: response.body as ReadableStream<Uint8Array>,
    cwd: folder,
    // Everything is inside one folder, called something like repo-main
    strip: 1,
    filter: (path, { type, size }) => {
      if (INSTALLED.test(path)) return false;
      if (type === 'Directory') return true;
      // No links: one could point at a file of this server, such as its .env
      if (type !== 'File' && type !== 'OldFile') return false;
      if (size > MAX_FILE || files === MAX_FILES || total + size > MAX_TOTAL) return false;
      files += 1;
      total += size;
      return true;
    },
  });
}
