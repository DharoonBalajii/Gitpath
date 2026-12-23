// Starts an import: in this process, or through a queue if there are separate workers.

import { after } from 'next/server';
import { logger } from '../logger';

/** Call this while answering a request. It doesn't wait for the import. */
export async function startImport(repositoryId: string): Promise<void> {
  const mode = process.env.PIPELINE_MODE ?? (process.env.REDIS_URL ? 'queue' : 'inline');
  if (mode !== 'inline') {
    const { enqueueImport } = await import('../queue/queues');
    await enqueueImport(repositoryId);
    return;
  }
  // Not just a promise that's left running: hosts may stop a process as soon as it has answered
  after(() => takeTurns(repositoryId));
}

let last: Promise<void> = Promise.resolve();

/** Reading a project takes a lot of memory, so there's only one at a time next to the website. */
function takeTurns(repositoryId: string): Promise<void> {
  last = last.then(async () => {
    const { importRepository } = await import('./import');
    await importRepository(repositoryId);
  }).catch((error: unknown) => logger.error('[import] Could not start', { repositoryId, error: String(error) }));
  return last;
}
