/**
 * How well someone knows an idea, and when to ask them about it again.
 *
 * The score is how likely it is that they know it, worked out from their answers with
 * Bayesian knowledge tracing. It allows for luck, since one option in four is right, and for
 * slips, so a single wrong answer doesn't undo everything.
 */

import type { Level } from './types';

/** Before the first answer */
const START = 0.25;
/** Picking up the idea from one question and its explanation */
const LEARN = 0.15;
/** Right without knowing */
const GUESS = 0.25;
/** Wrong in spite of knowing */
const SLIP = 0.1;

const PRACTISED = 0.7;
const MASTERED = 0.95;
/** As far as one sitting can get you. Mastering something means still knowing it another day. */
const SAME_DAY_LIMIT = 0.9;

export interface Mastery {
  level: number;
  /** 0 in rows from before scores were kept */
  score: number;
}

export function scoreOf(mastery: Mastery | null | undefined): number {
  if (!mastery) return START;
  if (mastery.score > 0) return mastery.score;
  return [START, 0.3, PRACTISED, MASTERED][mastery.level] ?? START;
}

/** The score after one more answer. `isReview` is true if they were asked the same some days ago. */
export function scoreAfter(score: number, right: boolean, isReview: boolean): number {
  const known = right ? score * (1 - SLIP) : score * SLIP;
  const unknown = (1 - score) * (right ? GUESS : 1 - GUESS);
  const now = known / (known + unknown);
  const next = now + (1 - now) * LEARN;
  // Someone who is past the limit already doesn't fall back to it for being right
  return right && !isReview ? Math.max(score, Math.min(next, SAME_DAY_LIMIT)) : next;
}

export function levelFor(score: number): Exclude<Level, 0> {
  return score >= MASTERED ? 3 : score >= PRACTISED ? 2 : 1;
}

/* ── When to ask again ─────────────────────────────────────────────── */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Days to wait after being right this many times in a row. Asking just before it's forgotten works best. */
const WAITS = [1, 3, 7, 21, 60];

export interface Schedule {
  /** Times in a row that it was right */
  box: number;
  dueAt: Date;
}

/** A right answer only moves the question along if it was due. Repeating it at once proves nothing. */
export function nextReview(before: Schedule | null, right: boolean, now: Date): Schedule {
  if (right && before && before.dueAt > now) return before;
  const box = right ? Math.min((before?.box ?? 0) + 1, WAITS.length - 1) : 0;
  return { box, dueAt: new Date(now.getTime() + WAITS[box]! * DAY_MS) };
}
