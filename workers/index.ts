// Worker entry point — run with: tsx workers/index.ts
// Keep this process separate from the Next.js server

import '../lib/load-env';
import { startImportWorker } from './import.worker';

const worker = startImportWorker();
console.log('[Workers] Waiting for imports');

// Finishes what it's doing before it stops
async function shutdown(signal: string) {
  console.log(`[Workers] Received ${signal}, shutting down...`);
  await worker.close();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
