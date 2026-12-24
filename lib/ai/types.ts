// What the rest of the app knows about AI. Which model answers is decided in index.ts.

import type * as z from 'zod/v4';

/** Everything the app asks an AI model to do */
export type AITask =
  /** Plan a course: which lessons there are, and what each is about */
  | 'outline'
  /** Write a lesson about how parts of a project fit together */
  | 'architecture-lesson'
  /** Write a lesson about how one function works */
  | 'logic-lesson'
  /** Repair example code that didn't run */
  | 'fix-example'
  /** Answer a quiz without having seen the answers, to find questions that aren't clear */
  | 'check-quiz'
  /** Answer a question in the tutor */
  | 'tutor'
  /** Say what is right and what is missing in someone's own explanation */
  | 'feedback';

export interface Request {
  task: AITask;
  /** Who it's for. Null for work nobody asked for, such as the outline of a public repository. */
  userId: string | null;
  /** The same in every request for this task. Models charge a fraction for text they've just seen. */
  instructions: string;
}

export interface JsonRequest<T> extends Request {
  input: string;
  schema: z.ZodType<T>;
  /**
   * The answer may be kept, and used for anyone who sends exactly the same thing.
   * Not for private code.
   */
  shareable?: boolean;
}

export interface ChatRequest extends Request {
  /** What the conversation is about. Stays the same from message to message. */
  background: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  /** Stops the answer, for example because the person has left */
  signal?: AbortSignal;
}

/** Tokens, which are what models charge for. A token is about three quarters of a word. */
export interface Usage {
  /** Charged in full */
  input: number;
  cacheWrite: number;
  cacheRead: number;
  /** Includes any thinking the model did first */
  output: number;
}

export type AIProblem =
  /** No AI is set up */
  | 'off'
  /** A spending limit has been reached */
  | 'budget'
  /** The provider is overloaded, or its own limit has been reached */
  | 'busy'
  /** The model wouldn't answer */
  | 'refused'
  /** Anything else, such as an answer that was cut off */
  | 'failed';

export class AIError extends Error {
  constructor(
    readonly problem: AIProblem,
    message: string,
  ) {
    super(message);
    this.name = 'AIError';
  }
}

export interface Reply {
  text: string;
  usage: Usage;
  /** Why the text can't be used. It still has to be paid for. */
  error?: AIError;
}

export interface Limits {
  maxTokens: number;
  /** How much to think before answering */
  effort: 'low' | 'medium' | 'high';
}

/** Something that can answer. Only called from index.ts, which looks after limits and costs. */
export interface AIProvider {
  label: string;
  model: string;
  /** In millionths of a dollar */
  costOf(usage: Usage): number;
  answer(request: Pick<JsonRequest<unknown>, 'instructions' | 'input' | 'schema'>, limits: Limits): Promise<Reply>;
  /** Gives the answer in pieces, then what it used */
  chat(request: Pick<ChatRequest, 'instructions' | 'background' | 'messages' | 'signal'>, limits: Limits): AsyncGenerator<string, Reply>;
}
