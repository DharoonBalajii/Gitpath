// What is saved in Lesson.logic and Quiz.details, and passed around while a lesson is written.

import type { Difficulty, QuizType } from '@prisma/client';
import type { Bundle } from '../logic/code/bundle';
import type { LogicTarget } from '../logic/code/select';
import type { PatternId } from '../logic/patterns/catalogue';
import type { LogicRun } from '../logic/questions';
import type { Symptom } from '../logic/types';
import type { ArchitecturalDecision, CodeSnippet } from '../types/index';

/** Lesson.logic: everything about the function that a lesson explains */
export interface LogicContent {
  target: LogicTarget;
  /** The function with what it uses from its own file, if it can be run like that */
  bundle: Bundle | null;
  /** The function in parts, in order. Lines are those of `target.code`. */
  steps: CodeStep[];
  /** Why it works, or why it's done this way */
  insight: string;
  /** What makes it go wrong */
  breaks: { title: string; text: string }[];
  /** Null until the lesson is written */
  demo: Demo | null;
}

export interface CodeStep {
  from: number;
  to: number;
  title: string;
  text: string;
}

/** Code that can be followed step by step */
export interface Demo {
  origin:
    /** Their own code, as it is */
    | 'own'
    /** A small version of it, because the real one needs a database or something like that */
    | 'rewrite'
    /** The example from the pattern library */
    | 'example';
  run: LogicRun;
}

/** Lesson.flow: what is passed from one part of the project to the next */
export interface FlowStep {
  from: string;
  to: string;
  label: string;
}

/** Quiz.details */
export interface QuizDetails {
  /** What picking each option mixes up, in the same order as the options */
  notes: (string | null)[];
  optionsAreCode: boolean;
  /** Shown below the question, if it's about a call that's too long to be part of it */
  call: string | null;
  /** The line of the code that it's about */
  line: number | null;
  /** The step in the lesson's demo that shows the answer */
  seeAt: { sample: number; step: number } | null;
  /** How the mistake in `codeContext` shows, if it has one */
  symptom?: Symptom;
}

/** What writing a lesson fills in. Fields that a kind of lesson doesn't have stay as they are. */
export interface WrittenLesson {
  /** PARTIAL: written without AI, from what the code itself shows */
  status: 'COMPLETED' | 'PARTIAL';
  title?: string;
  summary: string;
  explanation: string;
  analogy: string;
  patterns: PatternId[];
  logic?: LogicContent;
  flow?: FlowStep[];
  codeSnippets?: CodeSnippet[];
  decisions?: ArchitecturalDecision[];
  takeaways?: string[];
  mistakes?: string[];
  task?: string;
  quizzes: QuizDraft[];
}

/** Who a lesson is written for, and what may happen with it */
export interface WritingContext {
  /** The name of the project, such as "ana/shop" */
  project: string;
  /** Who opened it, if anyone did */
  userId: string | null;
  /** Whether the answers may be used again for the same code somewhere else. Not if it's private. */
  shareable: boolean;
  difficulty: Difficulty;
}

/** A question that's ready to be saved */
export interface QuizDraft {
  type: QuizType;
  question: string;
  options: string[];
  /** The text of the right option */
  correctAnswer: string;
  explanation: string;
  /** The code that the question is about */
  codeContext: string | null;
  difficulty: Difficulty;
  xpReward: number;
  pattern: PatternId | null;
  details: QuizDetails;
}
