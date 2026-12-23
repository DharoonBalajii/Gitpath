// Reads the settings from the same files as Next.js, for what runs outside of it: the worker and
// the scripts. This has to be their first import.

import { existsSync } from 'fs';

// Neither replaces what is set already, so the first one counts
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}
