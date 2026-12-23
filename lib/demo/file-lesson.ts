/**
 * An example lesson about how a few files work together, for visitors who haven't signed in.
 * Written by hand, about Gitpath itself. demo.test.ts checks that the code in it is still real.
 */

import type { FlowStep } from '../lessons/types';
import type { GeneratedLesson } from '../types/index';

export const fileLesson: GeneratedLesson & { moduleTitle: string; flow: FlowStep[] } = {
  moduleTitle: 'Backend and data',
  order: 2,
  title: 'What happens when you import a repo',
  description: 'How one request turns a GitHub address into work that takes a minute, without keeping you waiting.',
  difficulty: 'INTERMEDIATE',
  estimatedMinutes: 10,
  xpReward: 50,

  explanation: `Say you paste \`https://github.com/ana/shop\` and press Import. Your browser sends that address to \`app/api/repositories/route.ts\`, the **front door** of every import.

The route starts with questions that are quick to answer. Are you signed in? Is this a GitHub address? One no is enough to stop there, before anything is saved.

Then it asks the database whether \`ana/shop\` is there already. If someone imported it before, you get that one, and nothing has to be done twice.

If not, and GitHub says that the repo is public, the route saves a new row for it and calls \`startImport\`. That **doesn’t do the import**. It only makes sure that it will happen, and comes back right away. Fetching and reading a project takes much longer than a browser likes to wait, so the route answers first, and the slow work goes on behind it.`,

  flow: [
    { from: 'Your browser', to: 'Import route', label: 'sends the address' },
    { from: 'Import route', to: 'Database', label: 'asks for the repo, or adds it' },
    { from: 'Database', to: '`startImport`', label: 'gives the new row’s id' },
    { from: '`startImport`', to: 'Background work', label: 'starts it, without waiting' },
    { from: 'Background work', to: 'Your course', label: 'reads the code, plans lessons' },
  ],

  codeSnippets: [
    {
      filename: 'app/api/repositories/route.ts',
      language: 'typescript',
      explanation:
        'The request is checked against a description of what it should look like. If it doesn’t match, the route says what’s wrong and stops. The number 422 means “I understood you, but this can’t be right”.',
      highlight: [1, 2],
      code: `const parsed = importRepositorySchema.safeParse(body);
if (!parsed.success) {
  return NextResponse.json<APIResponse>(
    { success: false, error: parsed.error.errors[0]?.message ?? 'Validation error' },
    { status: 422 },
  );
}`,
    },
    {
      filename: 'app/api/repositories/route.ts',
      language: 'typescript',
      explanation:
        'Is the repo there already? Then that’s the answer, and nothing else happens. The exception is an import that failed: that one may be tried again.',
      highlight: [2, 3],
      code: `const existing = await findImported();
if (existing && !(await canRestart(existing))) {
  return NextResponse.json<APIResponse>({ success: true, data: existing });
}`,
    },
    {
      filename: 'lib/pipeline/start.ts',
      language: 'typescript',
      explanation:
        'Two ways to do the slow work later. With a queue, another program picks it up. Without one, `after` lets this program do it once the answer has been sent.',
      highlight: [4, 8],
      code: `const mode = process.env.PIPELINE_MODE ?? (process.env.REDIS_URL ? 'queue' : 'inline');
if (mode !== 'inline') {
  const { enqueueImport } = await import('../queue/queues');
  await enqueueImport(repositoryId);
  return;
}
// Not just a promise that's left running: hosts may stop a process as soon as it has answered
after(() => takeTurns(repositoryId));`,
    },
  ],

  flowDiagram: null,

  realWorldAnalogy:
    'It’s like the front desk of a dry cleaner. They take your coat, write a ticket and give you the number. They don’t clean it while you stand there. That happens in the back, and you can ask how it’s going with your number.',

  summary: 'The import route checks the request, makes sure the repo isn’t there already, saves it and starts the slow work. It answers before that work is done.',

  practiceTask:
    'Make the route turn down repos with more than 50,000 stars, with a friendly message. Which line has to come first: your check, or the one that saves the repo? Import a huge project to see whether it worked.',

  keyTakeaways: [
    'A route that starts slow work should answer before that work is done.',
    'Check who is asking, and what they sent, before you save anything.',
    'Looking before you create is what keeps the same work from being done twice.',
    'The new row’s id is the ticket: with it, the page can ask how far the import is.',
  ],

  architecturalDecisions: [
    {
      decision: 'Answer first, import afterwards',
      rationale: 'Fetching and reading a project can take a minute. Browsers and hosts give up on a request long before that.',
      alternatives: ['Do it all before answering'],
      tradeoffs: ['The page has to ask how far it is', 'A failed import has to be noticed and reported later'],
    },
  ],

  bestPractices: [
    'Describe what a request should look like, and check every request against it.',
    'Deal with everything that can be wrong first. What’s left is the case where all is well.',
    'Limit how often one person can start expensive work.',
  ],

  commonMistakes: [
    'Doing the import inside the route, so that the request runs out of time.',
    'Leaving out the look in the database, so that the same project is read again for everyone who asks.',
    'Starting the work without `after` or a queue. The host may stop the program as soon as it has answered.',
  ],

  relatedFiles: [
    'app/api/repositories/route.ts',
    'lib/validators/repository.ts',
    'lib/pipeline/start.ts',
    'lib/pipeline/import.ts',
    'app/api/repositories/[id]/status/route.ts',
  ],

  conceptsCovered: ['api-routes', 'validation', 'idempotency', 'job-queue', 'auth'],

  quizzes: [
    {
      type: 'MULTIPLE_CHOICE',
      question: 'Why does the route start the import without waiting for it?',
      options: [
        'Because fetching a project isn’t allowed inside a route',
        'Because it can take longer than a request may last',
        'Because the database can only save one repo at a time',
        'Because the browser does part of the import itself',
      ],
      correctAnswer: 'Because it can take longer than a request may last',
      explanation: 'A route could do it all, but browsers and hosts give up on slow requests. So it notes down what has to happen, answers, and the work goes on without anyone waiting.',
      difficulty: 'INTERMEDIATE',
      xpReward: 10,
    },
    {
      type: 'MULTIPLE_CHOICE',
      question: 'Two people import the same public repo, one after the other. What does the second one get?',
      options: [
        'An error that says the repo is taken',
        'A new import that replaces the first one',
        'The repo that’s already there',
        'A copy with lessons of its own',
      ],
      correctAnswer: 'The repo that’s already there',
      explanation: 'The route finds it in the database and returns it. The expensive part has been done, so nobody has to wait or pay for it twice.',
      codeContext: `const existing = await findImported();
if (existing && !(await canRestart(existing))) {
  return NextResponse.json<APIResponse>({ success: true, data: existing });
}`,
      difficulty: 'INTERMEDIATE',
      xpReward: 10,
    },
    {
      type: 'MULTIPLE_CHOICE',
      question: 'Someone sends “hello” in place of a GitHub address. What is saved in the database?',
      options: ['A repo with the name “hello”', 'A failed import', 'Nothing', 'Only their name and the time'],
      correctAnswer: 'Nothing',
      explanation: 'The check comes before anything is saved. The route answers with what’s wrong, and stops there.',
      difficulty: 'BEGINNER',
      xpReward: 5,
    },
  ],
};
