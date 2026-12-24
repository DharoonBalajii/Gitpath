// The shapes shared by everything that works on code logic:
// finding it (code/), running it (run/), asking about it (questions.ts) and showing it.

/** One thing that happened while the code ran */
export interface TraceStep {
  kind: StepKind;
  /** The line of the code that did it, counted from 1 */
  line: number;
  /** Which call this belongs to, as an index into `Trace.calls` */
  call: number;
  /** Variables of this call whose values changed since its previous step, written out as text */
  vars?: Record<string, string>;
  /** What a check came to, a call returned, an error said, or a log printed */
  value?: string;
}

export type StepKind =
  /** A function was called. `vars` has what it was given. */
  | 'enter'
  /** A line finished */
  | 'line'
  /** A condition was worked out */
  | 'check'
  /** A loop took its next item */
  | 'each'
  /** A small function passed to another one, such as `x => x > 2`, was given something and answered */
  | 'callback'
  /** The code is waiting for a promise */
  | 'wait'
  /** Nothing was left to do but wait for a timer, so the clock moved on */
  | 'time'
  | 'return'
  | 'throw'
  | 'log';

/** One call to a function while the code ran */
export interface TraceCall {
  name: string;
  /** How many calls it is inside of. The outermost is 0. */
  depth: number;
}

export interface Trace {
  steps: TraceStep[];
  calls: TraceCall[];
  outcome: Outcome;
  /** The code did more than was kept */
  truncated: boolean;
  /** Only if the code was probed for it */
  starts?: LineStart[];
  /**
   * Goes with `starts`: for each call, the one whose code made it, or 0 if that isn't known.
   * A small function belongs to the call it's written in.
   */
  callers?: number[];
}

/** A step comes when a line is done. An error can end a line before that, so this says when it started. */
export interface LineStart {
  line: number;
  /** The last line of the statement that starts there, without what's inside an `if` or a loop */
  to: number;
  /** Which call it belongs to, as in a step */
  call: number;
  /** The index of the next step */
  step: number;
  /** Only a piece of a statement that started above, such as `.filter((x) => x > 2)` on a line of its own */
  isPart: boolean;
}

export interface Outcome {
  kind: 'value' | 'error' | 'stopped';
  /** The value it came to, or what went wrong */
  text: string;
}

/** Code that can be run and followed step by step */
export interface RunnableCode {
  /** What people read. Lines in a trace refer to this. */
  code: string;
  language: 'typescript' | 'javascript';
  /** The same code with probes in it. This is what the sandbox runs. */
  probed: string;
}

export interface SampleRun {
  /** What to call, such as `countWords(["a", "b"])` */
  call: string;
  /** What this example is there to show */
  label: string;
  trace: Trace;
}

export type QuestionKind =
  | 'PREDICT_OUTPUT'
  | 'TRACE_VALUE'
  | 'WHAT_IF'
  | 'LOOP_COUNT'
  | 'NEXT_LINE'
  | 'FIND_BUG'
  | 'SPOT_PATTERN';

/** A question whose answer came from running the code */
export interface LogicQuestion {
  kind: QuestionKind;
  question: string;
  /** What is being called, if it's too long to be part of the question, which then says "this" */
  call: string | null;
  options: string[];
  /** Index into `options` */
  answer: number;
  /** For each option, why it is right, or what you'd have to mix up to pick it. Null if there's nothing to add. */
  notes: (string | null)[];
  explanation: string;
  /** The line the question is about */
  line?: number;
  /** Options and answers are code, not sentences */
  optionsAreCode: boolean;
  /** Only for FIND_BUG, which has a mistake in the code to show */
  bug?: { code: string; symptom: Symptom };
}

/** What a mistake does to an example */
export interface Symptom {
  call: string;
  /** What it should return */
  expected: string;
  actual: Outcome;
}
