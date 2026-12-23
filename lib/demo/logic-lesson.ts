/**
 * An example lesson about one function, for visitors who haven't signed in. The function is one
 * of Gitpath's own. The text is written by hand, in place of what AI does for other lessons.
 * What the function does, and most of the quiz, comes from running it: see build.ts.
 */

import type { LogicContent, QuizDraft } from '../lessons/types';
import type { LogicDemo } from './build';
import saved from './logic-lesson.json';

const { target, demo, quizzes } = saved as unknown as LogicDemo;

const why: QuizDraft = {
  type: 'WHY',
  question: 'Why are the numbers sorted before the loop starts?',
  options: [
    'So that numbers in the list twice are dropped',
    'So that a number only ever has to be compared with the latest run',
    'So that the longest run ends up first',
    'So that `push` puts each run in the right place',
  ],
  correctAnswer: 'So that a number only ever has to be compared with the latest run',
  explanation: 'In order, a number either follows the latest run or comes after a gap. No earlier run can still grow, so there’s no need to look at those again.',
  codeContext: target.code,
  difficulty: 'INTERMEDIATE',
  xpReward: 10,
  pattern: 'ranges',
  details: {
    notes: [
      'That’s what `new Set` does. Sorting keeps every number.',
      null,
      'Runs come out in the order of where they begin. How long they are makes no difference.',
      '`push` always adds to the end. It doesn’t look at what’s in the list.',
    ],
    optionsAreCode: false,
    call: null,
    line: 3,
    seeAt: null,
  },
};

const content: LogicContent = {
  target,
  bundle: null,
  demo,
  steps: [
    {
      from: 1,
      to: 2,
      title: 'Start with no runs',
      text: 'A run is a stretch of lines without a gap. Each one remembers where it begins, in `from`, and where it ends, in `to`. There are none yet.',
    },
    {
      from: 3,
      to: 3,
      title: 'Tidy up the list',
      text: '`new Set` leaves out numbers that are there twice, and `sort` puts the rest in order. `[5, 9, 4, 5]` becomes `[4, 5, 9]`.',
    },
    {
      from: 4,
      to: 4,
      title: 'Look at the latest run',
      text: 'It’s the last item of `runs`, and the only one that can still grow. For the first number there isn’t one, so `last` is `undefined`.',
    },
    {
      from: 5,
      to: 5,
      title: 'Make it longer',
      text: 'After a run that ends at 4, the number 5 comes next, so it becomes the new end. `last` is the same object that’s in `runs`, so the list changes with it.',
    },
    {
      from: 6,
      to: 6,
      title: 'Or start a new one',
      text: 'After a run that ends at 5, the number 9 leaves a gap. It gets a run of its own that begins and ends at 9.',
    },
  ],
  insight:
    'Sorting does the hard part. In a jumble, every number would have to be compared with every run so far. In order, one look at the latest run is enough, so a thousand numbers take a thousand looks.',
  breaks: [
    { title: 'Leave out the sort', text: '`lineRuns([3, 1, 2])` gives two runs, because 1 doesn’t come after 3. By the time 2 arrives, nobody looks at the run with 3 in it anymore.' },
    { title: 'Write `sort()` without a rule', text: 'JavaScript then compares numbers as if they were words, so 10 comes before 9. Lines 9 and 10 end up in two runs.' },
    { title: 'Leave out `last &&`', text: 'The first number has no run to look at. Asking `undefined` for its `to` stops the function with an error.' },
  ],
};

export const logicLesson = {
  heading: {
    title: 'Join lines that touch',
    description: 'A real function from Gitpath’s own code. It works out which lines to light up in the code you’re about to read.',
    moduleTitle: 'Clever loops',
    difficulty: 'BEGINNER',
    estimatedMinutes: 5,
    xpReward: 20,
  },
  summary: '`lineRuns` gets a list of line numbers and joins the ones that follow each other. From 2, 3 and 7 it makes two runs: 2 to 3, and 7 on its own.',
  analogy: 'You do the same when you tell someone which pages to read. You don’t say “4, 5, 6 and 9”. You say “4 to 6, and 9”.',
  content,
  patterns: target.patterns.map((p) => p.id),
  quizzes: [...quizzes, why],
};
