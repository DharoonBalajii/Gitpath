// Picks questions to practise: first what they're about to forget, then something new.

import { db } from '../db/client';
import type { PatternId } from '../logic/patterns/catalogue';
import type { KnownIdea } from './ideas';
import { findQuestion, libraryQuestions, toPublic, type FullQuestion } from './questions';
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
  const fresh = newQuestions(ideas, new Set(seen.map((s) => s.key)), limit - reviews.length);
  return { questions: [...reviews, ...fresh].map(toPublic), reviews: reviews.length, due };
}

/** From the library, about ideas in their own code that they know least. One for each idea, so there's some variety. */
export function newQuestions(ideas: ReadonlyMap<PatternId, KnownIdea>, seen: ReadonlySet<string>, count: number): FullQuestion[] {
  const own = [...ideas.values()].filter((idea) => idea.usedIn && idea.level < 3).sort((a, b) => a.score - b.score).map((idea) => idea.id);
  const order = [...new Set([...own, ...FIRST_IDEAS, ...ideas.keys()])];
  const fresh: FullQuestion[] = [];
  for (const id of order) {
    if (fresh.length >= count) break;
    const next = libraryQuestions(id).find((question) => !seen.has(question.key));
    if (next) fresh.push(next);
  }
  return fresh;
}
