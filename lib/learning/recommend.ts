/**
 * Picks LeetCode problems for someone: about ideas that are in their own code, more about
 * the ones they find hard, and not too easy or too difficult for where they are.
 */

import type { ProblemStatus } from '@prisma/client';
import { patternById, type PatternId } from '../logic/patterns/catalogue';
import { problemByNumber, problemUrl, type ProblemDifficulty } from '../logic/patterns/problems';
import type { Suggestion } from './types';

/** What is known about someone and an idea */
export interface Idea {
  id: PatternId;
  /** How likely it is that they know it, 0 to 1 (mastery.ts) */
  score: number;
  /** A function in their own code that uses it */
  usedIn: string | null;
  /** They got a question about it wrong, and haven't got it right since */
  missed: boolean;
}

export type Solved = ReadonlyMap<number, ProblemStatus>;

const LEVELS: ProblemDifficulty[] = ['Easy', 'Medium', 'Hard'];

/** Best first, and about different ideas as far as possible. */
export function suggestProblems(ideas: Idea[], solved: Solved, limit: number): Suggestion[] {
  const options = ideas.flatMap((idea) =>
    patternById(idea.id).problems.flatMap(([number, link]) => {
      const status = solved.get(number) ?? null;
      // Someone who got stuck should first get better at the idea with something else
      if (status === 'SOLVED' || (status === 'STUCK' && idea.score < 0.8)) return [];
      return [{ idea, number, link, status, worth: weightOf(idea) * fit(idea, problemByNumber(number)!.difficulty, solved) }];
    }),
  );

  const picked: Suggestion[] = [];
  const timesPicked = new Map<PatternId, number>();
  const worthNow = (o: (typeof options)[number]) => o.worth * 0.35 ** (timesPicked.get(o.idea.id) ?? 0);
  while (picked.length < limit) {
    const left = options.filter((o) => picked.every((p) => p.number !== o.number));
    if (!left.length) break;
    const best = left.reduce((a, b) => (worthNow(b) > worthNow(a) ? b : a));
    picked.push(toSuggestion(best.idea, best.number, best.link, best.status));
    timesPicked.set(best.idea.id, (timesPicked.get(best.idea.id) ?? 0) + 1);
  }
  return picked;
}

/** Every problem that belongs to an idea, easiest first */
export function problemsFor(idea: Idea, solved: Solved): Suggestion[] {
  return patternById(idea.id).problems.map(([number, link]) => ({ ...toSuggestion(idea, number, link, solved.get(number) ?? null), reason: null }));
}

function weightOf({ score, usedIn, missed }: Idea): number {
  return (1.2 - score) * (usedIn ? 1.6 : 1) * (missed ? 1.5 : 1);
}

function fit({ id, score }: Idea, difficulty: ProblemDifficulty, solved: Solved): number {
  // Problems they solved say more than a quiz can
  const done = patternById(id).problems.filter(([number]) => solved.get(number) === 'SOLVED').length;
  const right = Math.min(2, (score < 0.7 ? 0 : score < 0.95 ? 1 : 2) + done);
  return [1, 0.7, 0.3][Math.abs(LEVELS.indexOf(difficulty) - right)]!;
}

function toSuggestion(idea: Idea, number: number, link: string, status: ProblemStatus | null): Suggestion {
  const problem = problemByNumber(number)!;
  const { name } = patternById(idea.id);
  return {
    number,
    title: problem.title,
    url: problemUrl(problem),
    difficulty: problem.difficulty,
    pattern: { id: idea.id, name },
    link,
    reason: reasonFor(idea),
    status,
  };
}

function reasonFor({ usedIn, missed }: Idea): string | null {
  if (missed && usedIn) return `You missed a question about this idea, and \`${usedIn}\` in your code uses it.`;
  if (missed) return 'You missed a question about this idea.';
  return usedIn && `\`${usedIn}\` in your code uses the same idea.`;
}
