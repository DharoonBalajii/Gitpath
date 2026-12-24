/**
 * Finds the question that a key stands for. This runs on the server only: a question comes
 * with its answer here, and toPublic() takes that off before it goes to the browser.
 *
 * Keys:
 *   q:<id>              a question in a lesson, from the database
 *   p:<idea>:<kind>     a question about the example of an idea, from the pattern library
 */

import type { Lesson, Quiz, QuizType } from '@prisma/client';
import { db } from '../db/client';
import type { LogicContent, QuizDetails } from '../lessons/types';
import { exampleOf } from '../logic/patterns/bank';
import { isPatternId, type PatternId } from '../logic/patterns/catalogue';
import type { PlacedQuestion } from '../logic/questions';
import { readableBy } from '../queries/repository-access';
import { asList } from '../utils/lesson-content';
import { isCorrectOption } from '../utils/quiz';
import type { Question } from './types';

export interface FullQuestion extends Question {
  answer: string;
  /** In the same order as the options */
  notes: (string | null)[];
  explanation: string;
  seeAt: { sample: number; step: number } | null;
  pattern: PatternId | null;
  /** What it's about, in lessons that aren't about one idea */
  concepts: string[];
  quizId: string | null;
}

const LIBRARY_XP = 5;

/** A lesson, or the page of an idea, shows the right code. There would be nothing left to find. */
export const PRACTICE_ONLY: QuizType[] = ['FIND_BUG'];

/** Null if there is no such question, or if it belongs to a project that they may not see. */
export async function findQuestion(key: string, userId: string | null): Promise<FullQuestion | null> {
  const [source, id = '', kind] = key.split(':');
  if (source === 'p') return isPatternId(id) ? (libraryQuestions(id).find((q) => q.key === `p:${id}:${kind}`) ?? null) : null;
  if (source !== 'q' || !userId) return null;

  const quiz = await db.quiz.findUnique({
    where: { id, lesson: { module: { course: { repository: readableBy(userId) } } } },
    include: { lesson: { select: { conceptsCovered: true, logic: true } } },
  });
  return quiz && fromQuiz(quiz, quiz.lesson);
}

/** The questions about the example of an idea */
export function libraryQuestions(pattern: PatternId): FullQuestion[] {
  const { run, questions } = exampleOf(pattern);
  return questions.map((q) => fromLibrary(pattern, run.code, q));
}

function fromLibrary(pattern: PatternId, code: string, q: PlacedQuestion): FullQuestion {
  return {
    key: `p:${pattern}:${q.kind}`,
    type: q.kind,
    question: q.question,
    options: q.options,
    optionsAreCode: q.optionsAreCode,
    code: q.bug?.code ?? code,
    language: 'javascript',
    call: q.call,
    line: q.line ?? null,
    symptom: q.bug?.symptom ?? null,
    xp: LIBRARY_XP,
    answer: q.options[q.answer]!,
    notes: q.notes,
    explanation: q.explanation,
    seeAt: q.kind === 'SPOT_PATTERN' || q.bug ? null : { sample: q.sample, step: q.step },
    pattern,
    concepts: [],
    quizId: null,
  };
}

export function fromQuiz(quiz: Quiz, lesson: Pick<Lesson, 'conceptsCovered' | 'logic'>): FullQuestion {
  // Questions from before ideas were recognised have no details
  const details = quiz.details as unknown as QuizDetails | null;
  const logic = lesson.logic as unknown as LogicContent | null;
  // These two show the function as it is in the project. The others show the code that was run.
  const isTheirCode = quiz.type === 'SPOT_PATTERN' || quiz.type === 'WHY';
  const options = asList(quiz.options);
  return {
    key: `q:${quiz.id}`,
    type: quiz.type,
    question: quiz.question,
    options,
    optionsAreCode: details?.optionsAreCode ?? false,
    code: quiz.codeContext,
    language: (isTheirCode ? logic?.target.language : logic?.demo?.run.language) ?? 'typescript',
    call: details?.call ?? null,
    line: details?.line ?? null,
    symptom: details?.symptom ?? null,
    xp: quiz.xpReward,
    // Older ones may only have the letter of the right option
    answer: options.find((option) => isCorrectOption(option, quiz.correctAnswer)) ?? quiz.correctAnswer,
    notes: details?.notes ?? [],
    explanation: quiz.explanation,
    seeAt: details?.seeAt ?? null,
    pattern: quiz.pattern && isPatternId(quiz.pattern) ? quiz.pattern : null,
    concepts: lesson.conceptsCovered,
    quizId: quiz.id,
  };
}

/** Lists the fields one by one, so that nothing gives the answer away by accident. */
export function toPublic({ key, type, question, options, optionsAreCode, code, language, call, line, symptom, xp }: FullQuestion): Question {
  return { key, type, question, options, optionsAreCode, code, language, call, line, symptom, xp };
}
