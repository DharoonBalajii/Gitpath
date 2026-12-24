/**
 * Runs every example in the catalogue and makes its questions.
 * The result is saved in bank.json, so nothing has to be compiled or run to show a pattern.
 */

import { findBug } from '../find-bug';
import { makeRunnable } from '../run/probe';
import { run } from '../run/sandbox';
import { makeQuestions, spotPattern, type LogicRun, type PlacedQuestion } from '../questions';
import type { SampleRun } from '../types';
import { PATTERNS, type Pattern, type PatternId } from './catalogue';

export interface PatternEntry {
  run: LogicRun;
  questions: PlacedQuestion[];
}

export type PatternBank = Record<PatternId, PatternEntry>;

export async function buildPattern(pattern: Pattern): Promise<PatternEntry> {
  const runnable = makeRunnable(pattern.example.code, 'javascript');
  const samples: SampleRun[] = [];
  for (const { call, label } of pattern.example.samples) {
    const trace = await run(runnable.probed, call);
    samples.push({ call, label, trace });
  }
  const code = { ...runnable, samples };
  const wrong = pattern.example.samples.map((sample) => sample.wrong);
  const questions = await makeQuestions(code, 5, { wrong });
  const bug = await findBug(code, questions.find((q) => q.kind === 'WHAT_IF')?.line);
  return { run: code, questions: [...questions, spotPattern(pattern), ...(bug ? [bug] : [])] };
}

export async function buildBank(): Promise<PatternBank> {
  const entries: [PatternId, PatternEntry][] = [];
  for (const pattern of PATTERNS) entries.push([pattern.id, await buildPattern(pattern)]);
  return Object.fromEntries(entries) as PatternBank;
}

/** One entry to a line, so that changing one shows up as one changed line */
export function writeEntries(entries: object): string {
  const lines = Object.entries(entries).map(([id, entry]) => `${JSON.stringify(id)}: ${JSON.stringify(entry)}`);
  return `{\n${lines.join(',\n')}\n}\n`;
}
