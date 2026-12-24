// Takes imports from the queue. Runs outside Next.js, and as many of these can run as you like.

import { Worker } from 'bullmq';
import { importRepository } from '../lib/pipeline/import';
import { IMPORT_QUEUE, type ImportJob } from '../lib/queue/queues';
import { createRedisConnection } from '../lib/queue/redis';

export function startImportWorker(): Worker<ImportJob> {
  const worker = new Worker<ImportJob>(IMPORT_QUEUE, (job) => importRepository(job.data.repositoryId), {
    // BullMQ and this app use different versions of the Redis client's types
    connection: createRedisConnection() as never,
    // Most of an import is waiting: for GitHub, and for the plan
    concurrency: 2,
  });
  worker.on('failed', (job, error) => console.error(`[import] Job ${job?.id} failed:`, error.message));
  return worker;
}
