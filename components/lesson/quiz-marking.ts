// Gets an answer marked: by the server, or here if the right answers came with the page.

import type { Question, Suggestion, Verdict } from '@/lib/learning/types';
import { isCorrectOption } from '@/lib/utils/quiz';

/** The right answers by question key, for the example lessons. Nothing is saved then. */
export type KnownAnswers = Record<string, KnownAnswer>;

interface KnownAnswer extends Pick<Verdict, 'answer' | 'explanation' | 'seeAt'> {
  /** What picking each option mixes up, in the same order as the options */
  notes: (string | null)[];
  /** Where to go after a wrong answer */
  problem: Suggestion | null;
}

/** Something went wrong that can be said to the person as it is */
export class MarkingError extends Error {}

export async function markQuestion(question: Question, answer: string, known?: KnownAnswers): Promise<Verdict> {
  const right = known?.[question.key];
  if (right) return markHere(question, answer, right);

  let response: Response;
  try {
    response = await fetch('/api/answers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: question.key, answer }),
    });
  } catch {
    throw new MarkingError('We couldn’t check that. Look at your connection, then try again.');
  }
  const result = await response.json().catch(() => null);
  if (response.ok && result?.success) return result.data as Verdict;
  // 4xx answers explain themselves. Anything else is on our side.
  throw new MarkingError(response.status < 500 && result?.error ? result.error : 'We couldn’t check that. Try again in a moment.');
}

function markHere(question: Question, answer: string, right: KnownAnswer): Verdict {
  const isOpen = question.options.length === 0;
  const isRight = isOpen || isCorrectOption(answer, right.answer);
  return {
    outcome: isOpen ? 'open' : isRight ? 'right' : 'wrong',
    answer: question.options.find((option) => isCorrectOption(option, right.answer)) ?? right.answer,
    note: right.notes[question.options.indexOf(answer)] ?? null,
    explanation: right.explanation,
    seeAt: right.seeAt,
    xp: isRight ? question.xp : 0,
    idea: null,
    problem: isRight ? null : right.problem,
  };
}
