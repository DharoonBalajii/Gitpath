// Turns questions into quizzes that can be saved, and checks the ones that AI wrote.

import type { Difficulty } from '@prisma/client';
import { AIError, generateJson } from '../ai';
import { logger } from '../logger';
import type { Pattern } from '../logic/patterns/catalogue';
import { shuffle, type LogicRun, type PlacedQuestion } from '../logic/questions';
import { CHECK_QUIZ } from './prompts';
import { checkSchema, type WrittenQuestion } from './schemas';
import type { QuizDraft } from './types';

/** More than one of these is worth more, because it takes following the code */
const XP: Partial<Record<PlacedQuestion['kind'], number>> = { FIND_BUG: 10, TRACE_VALUE: 10, WHAT_IF: 10, NEXT_LINE: 8, LOOP_COUNT: 8 };

/** A question whose answer came from running the code */
export function draftFromRun(question: PlacedQuestion, run: LogicRun, pattern: Pattern | null): QuizDraft {
  const { kind, options, answer, notes, explanation, optionsAreCode, call, line, sample, step, bug } = question;
  return {
    type: kind,
    question: question.question,
    options,
    correctAnswer: options[answer]!,
    explanation,
    codeContext: bug?.code ?? run.code,
    difficulty: kind === 'TRACE_VALUE' || kind === 'WHAT_IF' || kind === 'FIND_BUG' ? 'INTERMEDIATE' : 'BEGINNER',
    xpReward: XP[kind] ?? 5,
    pattern: pattern?.id ?? null,
    details: {
      notes,
      optionsAreCode,
      call,
      line: line ?? null,
      // The demo runs the code without the mistake
      seeAt: kind === 'SPOT_PATTERN' || bug ? null : { sample, step },
      ...(bug && { symptom: bug.symptom }),
    },
  };
}

interface Context {
  /** The code that the questions are about, as the model gets to see it */
  code: string;
  /** The code to show next to a question, if there's one piece of it */
  shown: string | null;
  userId: string | null;
  shareable: boolean;
  difficulty: Difficulty;
  pattern: Pattern | null;
}

/**
 * Keeps the questions that have one clear answer. The model gets them again without knowing
 * which answer it had in mind, and only those it answers the same way are used.
 */
export async function draftsFromAI(written: WrittenQuestion[], limit: number, context: Context): Promise<QuizDraft[]> {
  const questions = written.filter(isUsable).map((q) => {
    const options = shuffle([{ text: q.right.trim(), why: null }, ...q.wrong.slice(0, 3)], q.question).map((o) => ({ text: o.text.trim(), why: o.why }));
    return { ...q, options, answer: options.findIndex((o) => o.text === q.right.trim()) };
  });
  if (!questions.length) return [];

  let answers: Map<number, string>;
  try {
    const checked = await generateJson({
      task: 'check-quiz',
      userId: context.userId,
      shareable: context.shareable,
      instructions: CHECK_QUIZ,
      input: `<code>\n${context.code}\n</code>\n\n${questions
        .map((q, i) => `Question ${i + 1}: ${q.question}\n${q.options.map((o, j) => `${LETTERS[j]}. ${o.text}`).join('\n')}`)
        .join('\n\n')}`,
      schema: checkSchema,
    });
    answers = new Map(checked.answers.map((a) => [a.question - 1, a.answer.trim().toUpperCase().charAt(0)]));
  } catch (error) {
    if (!(error instanceof AIError)) throw error;
    // Rather no question than one that may have the wrong answer
    return [];
  }

  const agreed = questions.filter((q, i) => answers.get(i) === LETTERS[q.answer]);
  if (agreed.length < questions.length) logger.info('[quiz] Left out questions without one clear answer', { asked: questions.length, kept: agreed.length });
  return agreed.slice(0, limit).map((q) => ({
    type: 'WHY',
    question: q.question.trim(),
    options: q.options.map((o) => o.text),
    correctAnswer: q.right.trim(),
    explanation: q.explanation.trim(),
    codeContext: context.shown,
    difficulty: context.difficulty,
    xpReward: 10,
    pattern: context.pattern?.id ?? null,
    details: { notes: q.options.map((o) => o.why?.trim() || null), optionsAreCode: false, call: null, line: null, seeAt: null },
  }));
}

const LETTERS = ['A', 'B', 'C', 'D'];

function isUsable({ question, right, wrong }: WrittenQuestion): boolean {
  const options = [right, ...wrong.map((w) => w.text)].map((text) => text.trim().toLowerCase());
  return question.trim() !== '' && wrong.length >= 3 && options.every(Boolean) && new Set(options).size === options.length;
}
