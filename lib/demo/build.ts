/**
 * Makes the parts of the example lesson that come from the code itself, in the same way as for
 * any other lesson. `pnpm patterns:build` runs this and saves the result in logic-lesson.json.
 */

import { readFileSync } from 'fs';
import { quizFrom, tryOut } from '../lessons/logic';
import type { Demo, QuizDraft } from '../lessons/types';
import { findLogic, type LogicTarget } from '../logic/code/select';
import { patternById } from '../logic/patterns/catalogue';

/** One of Gitpath's own functions. It works out which lines to highlight in a lesson. */
const SOURCE = { path: 'lib/utils/code.ts', name: 'lineRuns' };

const CALLS = [
  { call: 'lineRuns([2, 3, 7])', shows: 'Two of them touch' },
  { call: 'lineRuns([5, 9, 4, 5])', shows: 'Out of order, and one is there twice' },
];

export interface LogicDemo {
  target: LogicTarget;
  demo: Demo;
  quizzes: QuizDraft[];
}

export async function buildDemo(): Promise<LogicDemo> {
  const code = readFileSync(new URL(`../../${SOURCE.path}`, import.meta.url), 'utf8');
  const target = (await findLogic([{ path: SOURCE.path, code }])).find((t) => t.name === SOURCE.name);
  const idea = target?.patterns[0];
  if (!target || !idea) throw new Error(`There is nothing to teach about ${SOURCE.name} in ${SOURCE.path}`);

  const { run, problems } = await tryOut(target.code, 'typescript', CALLS);
  if (!run || problems.length) throw new Error(problems.join('\n'));
  const demo: Demo = { origin: 'own', run };
  return { target, demo, quizzes: await quizFrom({ target }, demo, patternById(idea.id)) };
}
