// Picks questions to practise: first what they're about to forget, then something new.

import { db } from '../db/client';
import type { PatternId } from '../logic/patterns/catalogue';
import { readableBy } from '../queries/repository-access';
import type { KnownIdea } from './ideas';
import { findQuestion, fromQuiz, libraryQuestions, toPublic, type FullQuestion } from './questions';
import type { Question } from './types';

export interface Practice {
  questions: Question[];
  /** How many of them they have answered before, some days ago */
  reviews: number;
  /** How many are waiting altogether */
  due: number;
}

/** From easier to harder, for people who haven't imported anything */
const FIRST_IDEAS: PatternId[] = ['running-total', 'best-so-far', 'counting', 'guard-clauses', 'early-exit', 'lookup-table', 'filter-and-map', 'seen-set'];

export async function practiceFor(userId: string, ideas: ReadonlyMap<PatternId, KnownIdea>, limit = 6): Promise<Practice> {
  const where = { userId, dueAt: { lte: new Date() } };
  const [items, due, seen] = await Promise.all([
    db.reviewItem.findMany({ where, orderBy: [{ box: 'asc' }, { dueAt: 'asc' }], take: limit * 2 }),
    db.reviewItem.count({ where }),
    db.reviewItem.findMany({ where: { userId, key: { startsWith: 'p:' } }, select: { key: true } }),
  ]);

  const reviews: FullQuestion[] = [];
  for (const { key } of items) {
    if (reviews.length === limit) break;
    const question = await findQuestion(key, userId);
    // Null if the project it's about is gone, or has become private
    if (question) reviews.push(question);
  }
  const room = limit - reviews.length;
  const fresh = room ? newQuestions(ideas, new Set(seen.map((s) => s.key)), room, await bugsInTheirCode(userId)) : [];
  return { questions: [...reviews, ...fresh].map(toPublic), reviews: reviews.length, due };
}

/** From lessons they have finished, so they know the code by now, without the mistake */
async function bugsInTheirCode(userId: string): Promise<FullQuestion[]> {
  const isNew = { type: 'FIND_BUG' as const, reviews: { none: { userId } } };
  const finished = await db.userProgress.findMany({
    where: { userId, status: 'COMPLETED', lesson: { quizzes: { some: isNew }, module: { course: { repository: readableBy(userId) } } } },
    orderBy: { completedAt: 'desc' },
    take: 2,
    select: { lesson: { select: { conceptsCovered: true, logic: true, quizzes: { where: isNew, take: 1 } } } },
  });
  return finished.flatMap(({ lesson }) => lesson?.quizzes.map((quiz) => fromQuiz(quiz, lesson)) ?? []);
}

/**
 * From the library, about ideas in their own code that they know least. One for each idea, so
 * there's some variety. Every third one is a bug to find, in their own code if there is any.
 */
export function newQuestions(ideas: ReadonlyMap<PatternId, KnownIdea>, seen: ReadonlySet<string>, count: number, ownBugs: FullQuestion[] = []): FullQuestion[] {
  const own = [...ideas.values()].filter((idea) => idea.usedIn && idea.level < 3).sort((a, b) => a.score - b.score).map((idea) => idea.id);
  const left = new Set([...own, ...FIRST_IDEAS, ...ideas.keys()]);
  const pick = (fits: (question: FullQuestion) => boolean) => {
    for (const id of left) {
      const question = libraryQuestions(id).find((q) => !seen.has(q.key) && fits(q));
      if (question) return question;
    }
    return null;
  };

  const bugs = [...ownBugs];
  const fresh: FullQuestion[] = [];
  while (fresh.length < count) {
    const isBugNext = fresh.length % 3 === 1;
    const next = (isBugNext && bugs.shift()) || pick((q) => (q.type === 'FIND_BUG') === isBugNext) || pick(() => true);
    if (!next) break;
    fresh.push(next);
    if (next.pattern) left.delete(next.pattern);
  }
  return fresh;
}
