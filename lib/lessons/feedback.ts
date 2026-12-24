// Tells people how well their own explanation of a function matches what it does.

import { generateJson } from '../ai';
import { recordAnswer } from '../learning/progress';
import { isPatternId } from '../logic/patterns/catalogue';
import { numbered } from './logic';
import { FEEDBACK } from './prompts';
import { feedbackSchema } from './schemas';
import type { LogicContent } from './types';

const XP = 15;

export interface Feedback {
  verdict: 'GOT_IT' | 'ALMOST' | 'NOT_YET';
  right: string;
  missing: string;
  nudge: string;
  xp: number;
}

export async function giveFeedback(
  userId: string,
  lesson: { id: string; summary: string; patterns: string[] },
  { target, insight }: LogicContent,
  explanation: string,
): Promise<Feedback> {
  const written = await generateJson({
    task: 'feedback',
    userId,
    instructions: FEEDBACK,
    input: [
      `<code>\n${numbered(target.code)}\n</code>`,
      `What it does, for you to compare with: ${lesson.summary}${insight ? ` ${insight}` : ''}`,
      `<explanation>\n${explanation}\n</explanation>`,
    ].join('\n\n'),
    schema: feedbackSchema,
  });

  const word = written.verdict.toUpperCase().replace(/\W+/g, '_');
  const verdict = word === 'GOT_IT' || word === 'NOT_YET' ? word : 'ALMOST';
  const pattern = lesson.patterns.find(isPatternId) ?? null;
  const { xp } = await recordAnswer(userId, {
    key: `e:${lesson.id}`,
    quizId: null,
    answer: explanation,
    right: verdict === 'GOT_IT',
    comesBack: false,
    xp: XP,
    // Not getting it across in words isn't the same as not knowing it
    pattern: verdict === 'GOT_IT' ? pattern : null,
    concepts: [],
  });
  return { verdict, right: written.right.trim(), missing: written.missing.trim(), nudge: written.nudge.trim(), xp };
}
