// Runs the example of every pattern, and that of the lesson for visitors, and saves what happened
// along with their questions. Run it after changing lib/logic/patterns/catalogue.ts or
// lib/utils/code.ts:  pnpm patterns:build

import { writeFileSync } from 'fs';
import { buildDemo } from '../lib/demo/build';
import { buildBank, writeEntries } from '../lib/logic/patterns/build';

function save(path: string, entries: object): string {
  const text = writeEntries(entries);
  writeFileSync(new URL(`../${path}`, import.meta.url), text);
  return `${Math.round(text.length / 1024)} KB`;
}

async function main() {
  const bank = await buildBank();
  const questions = Object.values(bank).reduce((n, { questions }) => n + questions.length, 0);
  console.log(`Saved ${Object.keys(bank).length} patterns and ${questions} questions (${save('lib/logic/patterns/bank.json', bank)})`);

  const demo = await buildDemo();
  console.log(`Saved the example lesson with ${demo.quizzes.length} questions (${save('lib/demo/logic-lesson.json', demo)})`);
}

void main();
