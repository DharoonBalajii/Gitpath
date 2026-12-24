import { Queue } from 'bullmq';
import { createRedisConnection } from './redis';

export const IMPORT_QUEUE = 'repo-import';

export interface ImportJob {
  repositoryId: string;
}

let queue: Queue<ImportJob> | null = null;

export async function enqueueImport(repositoryId: string): Promise<void> {
  // BullMQ and this app use different versions of the Redis client's types
  queue ??= new Queue<ImportJob>(IMPORT_QUEUE, { connection: createRedisConnection() as never });
  await queue.add('import', { repositoryId }, {
    // It isn't tried again by itself: if it fails, people see why and can import it again
    attempts: 1,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 200 },
  });
}
