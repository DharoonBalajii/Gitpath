// The example lessons aren't in the database, so their answers come with the page, which marks them itself.

import type { Quiz } from '@prisma/client';
import type { KnownAnswers } from '../../components/lesson/quiz-marking';
import { scoreOf } from '../learning/mastery';
import { fromQuiz, toPublic } from '../learning/questions';
import { suggestProblems } from '../learning/recommend';
import type { Question } from '../learning/types';
import type { LogicContent, QuizDraft } from '../lessons/types';
import type { GeneratedQuiz } from '../types/index';

export function quizForVisitors(
  quizzes: readonly (QuizDraft | GeneratedQuiz)[],
  logic: LogicContent | null = null,
): { questions: Question[]; answers: KnownAnswers } {
  const full = quizzes.map((quiz, i) =>
    fromQuiz(
      { codeContext: null, pattern: null, details: null, ...quiz, id: `example-${i}` } as unknown as Quiz,
      { conceptsCovered: [], logic: logic as never },
    ),
  );
  return {
    questions: full.map(toPublic),
    answers: Object.fromEntries(
      full.map(({ key, answer, notes, explanation, seeAt, pattern }) => {
        const [problem] = pattern ? suggestProblems([{ id: pattern, score: scoreOf(null), usedIn: null, missed: true }], new Map(), 1) : [];
        return [key, { answer, notes, explanation, seeAt, problem: problem ? { ...problem, reason: null } : null }];
      }),
    ),
  };
}
