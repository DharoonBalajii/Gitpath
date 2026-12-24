// The examples of the pattern library, run and with their questions. It has the answers, so
// only what someone needs may go to the browser. Made by `pnpm patterns:build`.

import saved from './bank.json';
import type { PatternBank, PatternEntry } from './build';
import type { PatternId } from './catalogue';

const bank = saved as unknown as PatternBank;

export function exampleOf(pattern: PatternId): PatternEntry {
  return bank[pattern];
}
