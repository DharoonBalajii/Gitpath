// What the browser and the server tell each other about questions and practice.

import type { ProblemStatus, QuizType } from '@prisma/client';
import type { PatternId } from '../logic/patterns/catalogue';
import type { ProblemDifficulty } from '../logic/patterns/problems';
import type { Symptom } from '../logic/types';

/** A question as the browser gets it. The answer stays on the server until someone has picked one. */
export interface Question {
  /** Says where the question is from, see questions.ts */
  key: string;
  type: QuizType;
  question: string;
  /** Empty for a question to answer in your own words, which older lessons have */
  options: string[];
  optionsAreCode: boolean;
  code: string | null;
  language: string;
  /** What is being called, if that's too long to be part of the question */
  call: string | null;
  /** The line of the code that it's about */
  line: number | null;
  /** How the mistake in the code shows, if there is one to find */
  symptom: Symptom | null;
  xp: number;
}

/** What the server says about an answer */
export interface Verdict {
  outcome: 'right' | 'wrong' | 'open';
  /** The right answer. One of the options, unless there are none. */
  answer: string;
  /** What someone who picks this is mixing up, or what makes it right */
  note: string | null;
  explanation: string;
  /** The step of the lesson's example that shows the answer */
  seeAt: { sample: number; step: number } | null;
  /** What it earned. Nothing the second time, or for people who aren't signed in. */
  xp: number;
  /** How well they know the idea now, if the question is about one */
  idea: { id: PatternId; name: string; level: Level; was: Level } | null;
  /** Where to practise the idea, after a wrong answer */
  problem: Suggestion | null;
}

export interface LessonDone {
  /** For the lesson and its quiz together. 0 if it was finished before. */
  xp: number;
  level: number;
  leveledUp: boolean;
}

/** 0: not met yet, 1: introduced, 2: practised, 3: mastered */
export type Level = 0 | 1 | 2 | 3;

/** A LeetCode problem, and why it's worth doing now */
export interface Suggestion {
  number: number;
  title: string;
  url: string;
  difficulty: ProblemDifficulty;
  pattern: { id: PatternId; name: string };
  /** What it has to do with the idea */
  link: string;
  /** Why this one, for this person */
  reason: string | null;
  status: ProblemStatus | null;
}
