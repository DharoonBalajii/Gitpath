import type { AIProblem } from '../ai/types';

/** What to say when AI couldn't do something, and what people can do about it. */
export function sayProblem(code: unknown, task: 'lesson' | 'feedback'): { title: string; help: string; canRetry: boolean } {
  const isLesson = task === 'lesson';
  switch (code as AIProblem | undefined) {
    case 'off':
      return {
        title: isLesson ? 'There’s no AI here to write this lesson' : 'There’s no AI here to read it',
        help: 'Whoever runs this copy of Gitpath can connect one. Lessons about single functions, practice and the library work without it.',
        canRetry: false,
      };
    case 'budget':
      return {
        title: 'Today’s AI budget is used up',
        help: `It starts again at midnight UTC. ${isLesson ? 'Lessons that are written already, practice and the library still work.' : 'The quiz still works, and so does practice.'}`,
        canRetry: false,
      };
    case 'busy':
      return { title: 'The AI is busy', help: 'A lot of people are asking right now. Try again in a minute.', canRetry: true };
    case 'refused':
      return {
        title: isLesson ? 'The AI won’t write about this code' : 'The AI won’t judge this one',
        help: isLesson ? 'That can happen with code that looks harmful, even when it isn’t. Carry on with the next lesson.' : 'Try putting it another way.',
        canRetry: !isLesson,
      };
    default:
      return {
        title: isLesson ? 'This lesson couldn’t be written' : 'We couldn’t get feedback',
        help: 'Something went wrong on our side. Try again now, or in a few minutes.',
        canRetry: true,
      };
  }
}
