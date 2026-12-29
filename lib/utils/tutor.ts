import type { AIProblem } from '../ai/types';
import { conceptPhrase } from './concepts';

/** The longest question /api/tutor accepts, in characters */
export const MAX_QUESTION_LENGTH = 2000;

/** How many questions /api/tutor answers for one person in an hour */
export const QUESTIONS_PER_HOUR = 20;

interface StarterLesson {
  title: string;
  files: string[];
  concepts: string[];
  functionName?: string;
  /** The function keeps something from going wrong, and that isn't what LeetCode problems are about */
  isSafeguard?: boolean;
}

/** Three questions to start with. A lesson about one function has better ones than one about files. */
export function starterQuestions(lesson: StarterLesson): string[] {
  if (lesson.functionName) {
    return [
      `Can you walk me through ${lesson.functionName} with an example?`,
      'Why is it done this way, and what else would work?',
      lesson.isSafeguard ? 'What could go wrong if this wasn’t there?' : 'Which LeetCode problem should I try after this?',
    ];
  }
  const [file] = lesson.files;
  const [concept] = lesson.concepts;
  return [
    ...(file ? [`What does ${file} do?`] : []),
    ...(concept ? [`Where does this repo use ${conceptPhrase(concept)}?`] : []),
    `Can you explain “${lesson.title}” more simply?`,
    'Which file should I read first?',
    'How do the main parts fit together?',
  ].slice(0, 3);
}

export interface TutorEvent {
  /** The next piece of the answer */
  delta?: string;
  /** Sent last, once the whole answer is saved */
  done?: boolean;
  /** Sent last instead, if there won't be any more */
  error?: AIProblem;
  sessionId?: string;
}

/** Reads what /api/tutor streams back, one event at a time. Throws if the connection drops. */
export async function* readTutorEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<TutorEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      // The last one may still be arriving
      buffer = events.pop() ?? '';
      for (const event of events) {
        if (event.startsWith('data: ')) yield JSON.parse(event.slice('data: '.length)) as TutorEvent;
      }
    }
  } finally {
    // Does nothing if the stream has already ended
    await reader.cancel().catch(() => {});
  }
}

/** An answer as it should be read aloud, without Markdown's symbols. */
export function spokenText(markdown: string): string {
  return markdown
    .replace(/^\s*```.*$/gm, '')
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
