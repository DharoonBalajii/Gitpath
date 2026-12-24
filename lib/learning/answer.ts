// Marks an answer, saves what it says about the person, and tells them what they need to know.

import { solvedProblems } from './ideas';
import { scoreOf } from './mastery';
import { recordAnswer } from './progress';
import type { FullQuestion } from './questions';
import { suggestProblems } from './recommend';
import type { Verdict } from './types';

/** Without a user, as for visitors who try out the library, nothing is saved. */
export async function markAnswer(question: FullQuestion, answer: string, userId: string | null): Promise<Verdict> {
  const { pattern, options } = question;
  const isOpen = options.length === 0;
  const right = isOpen || answer === question.answer;
  // Nobody marks an open question, so it says nothing about what they know
  const about = isOpen ? { pattern: null, concepts: [] } : { pattern, concepts: question.concepts };
  const recorded = userId ? await recordAnswer(userId, { ...question, ...about, answer, right, comesBack: !isOpen }) : { xp: 0, idea: null };

  const verdict: Verdict = {
    outcome: isOpen ? 'open' : right ? 'right' : 'wrong',
    answer: question.answer,
    note: question.notes[options.indexOf(answer)] ?? null,
    explanation: question.explanation,
    seeAt: question.seeAt,
    ...recorded,
    problem: null,
  };
  if (right || !pattern) return verdict;

  // Somewhere to practise what they just missed. Easy, because they did miss it.
  const solved = userId ? await solvedProblems(userId) : new Map();
  const [problem] = suggestProblems([{ id: pattern, score: scoreOf(null), usedIn: null, missed: true }], solved, 1);
  return { ...verdict, problem: problem ? { ...problem, reason: null } : null };
}
