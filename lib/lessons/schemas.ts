/**
 * The forms that AI answers have to take. Every field is required, and limits that a model
 * can't be held to, such as how many items a list may have, are applied in code afterwards.
 *
 * Questions have the right answer and the wrong ones in separate fields. Asked for a list of
 * options and which one is right, a model puts the right one first too often, or miscounts.
 */

import * as z from 'zod/v4';

const question = z.object({
  question: z.string(),
  right: z.string(),
  wrong: z.array(z.object({ text: z.string(), why: z.string().describe('What someone who picks this is mixing up') })),
  explanation: z.string(),
});
export type WrittenQuestion = z.infer<typeof question>;

export const outlineSchema = z.object({
  title: z.string(),
  description: z.string(),
  difficulty: z.string().describe('BEGINNER, INTERMEDIATE or ADVANCED'),
  goals: z.array(z.string()),
  tags: z.array(z.string()),
  modules: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      lessons: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
          difficulty: z.string().describe('BEGINNER, INTERMEDIATE or ADVANCED'),
          logic: z.string().describe('The number of the function that it explains, such as "L3", or "" for a lesson about files'),
          files: z.array(z.string()),
          concepts: z.array(z.string()).describe('One to three topics in kebab-case'),
        }),
      ),
    }),
  ),
});
export type Outline = z.infer<typeof outlineSchema>;

export const architectureSchema = z.object({
  summary: z.string(),
  explanation: z.string().describe('Markdown without headings of the first level'),
  parts: z.array(z.object({ file: z.string(), from: z.int(), to: z.int(), explanation: z.string() })),
  flow: z.array(z.object({ from: z.string(), to: z.string(), label: z.string() })),
  analogy: z.string(),
  decisions: z.array(z.object({ decision: z.string(), why: z.string(), alternative: z.string(), tradeoff: z.string() })),
  takeaways: z.array(z.string()),
  mistakes: z.array(z.string()),
  task: z.string(),
  questions: z.array(question),
});
export type WrittenArchitecture = z.infer<typeof architectureSchema>;

const calls = z.array(z.object({ call: z.string(), shows: z.string() }));

export const logicSchema = z.object({
  title: z.string(),
  summary: z.string(),
  idea: z.string().describe('The id of the main idea'),
  notThere: z.array(z.string()).describe('Ids of recognized ideas that the function doesn’t really use'),
  steps: z.array(z.object({ from: z.int(), to: z.int(), title: z.string(), text: z.string() })),
  insight: z.string(),
  breaks: z.array(z.object({ title: z.string(), text: z.string() })),
  analogy: z.string(),
  demo: z.object({ code: z.string(), calls }),
  questions: z.array(question),
});
export type WrittenLogic = z.infer<typeof logicSchema>;

export const exampleSchema = z.object({ code: z.string(), calls });
export type WrittenExample = z.infer<typeof exampleSchema>;

export const checkSchema = z.object({
  answers: z.array(z.object({ question: z.int(), answer: z.string().describe('The letter of the option, or "?"') })),
});

export const feedbackSchema = z.object({
  verdict: z.string().describe('GOT_IT, ALMOST or NOT_YET'),
  right: z.string(),
  missing: z.string(),
  nudge: z.string(),
});
