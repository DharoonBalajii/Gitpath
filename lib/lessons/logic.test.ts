import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIError, generateJson } from '../ai';
import { bundle } from '../logic/code/bundle';
import { findLogic } from '../logic/code/select';
import { exampleOf } from '../logic/patterns/bank';
import { PATTERNS } from '../logic/patterns/catalogue';
import { basicLogicLesson, quizFrom, writeLogicLesson } from './logic';
import type { LogicContent, WritingContext } from './types';
import type { WrittenLogic } from './schemas';

vi.mock('../db/client', () => ({ db: {} }));
vi.mock('../logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../ai', async () => ({ ...(await import('../ai/types')), generateJson: vi.fn() }));

const TALLY = `export function tally(words: string[]) {
  const counts: Record<string, number> = {};
  for (const word of words) {
    counts[word] = (counts[word] ?? 0) + 1;
  }
  return counts;
}
`;
const NEEDS_DATABASE = `export async function tally(day: string) {
  const counts: Record<string, number> = {};
  for (const vote of await db.vote.findMany({ where: { day } })) {
    counts[vote.name] = (counts[vote.name] ?? 0) + 1;
  }
  return counts;
}
`;

const READ_NOTE = `export function readNote(id: number, user: string, notes: Record<number, { owner: string; text: string }>) {
  const note = notes[id];
  if (!note) return 'Not found';
  if (note.owner !== user) {
    return 'Not found';
  }
  return note.text;
}
`;

const context: WritingContext = { project: 'ana/votes', userId: 'ana', shareable: true, difficulty: 'BEGINNER' };

async function contentOf(code: string): Promise<LogicContent> {
  const [target] = await findLogic([{ path: 'lib/tally.ts', code }], 1);
  return { target: target!, bundle: bundle(code, target!), steps: [], insight: '', breaks: [], demo: null };
}

const question = {
  question: 'Why does it start with an empty object?',
  right: 'Every word adds to it',
  wrong: [{ text: 'JavaScript wants a value', why: 'It may stay empty.' }, { text: 'To clear the last result', why: 'Each call has its own.' }, { text: 'It’s faster', why: 'It makes no difference.' }],
  explanation: 'Before the first word there’s nothing to count.',
};
const written: WrittenLogic = {
  title: 'Count how often each word appears',
  summary: 'It counts words.',
  idea: 'counting',
  notThere: [],
  steps: [{ from: 1, to: 2, title: 'Start', text: 'Nothing is counted yet.' }, { from: 3, to: 5, title: 'Count', text: 'One more for this word.' }],
  insight: 'One look at each word is enough.',
  breaks: [{ title: 'No words', text: 'Then the result is empty.' }],
  analogy: 'Like tallying votes.',
  demo: { code: '', calls: [{ call: "tally(['tea'])", shows: 'One word' }, { call: "tally(['tea', 'milk', 'tea'])", shows: 'One comes back' }] },
  questions: [question],
};

/** What the AI answers, by task. The one that checks quizzes knows that the right answers are right. */
function answerWith(answers: { lesson?: Partial<WrittenLogic>; fixed?: WrittenLogic['demo']; letter?: string }) {
  vi.mocked(generateJson).mockImplementation(async ({ task, input }) => {
    if (task === 'logic-lesson') return { ...written, ...answers.lesson } as never;
    if (task === 'fix-example') return (answers.fixed ?? { code: '', calls: [] }) as never;
    const right = /^([A-D])\. Every word adds to it$/m.exec(input)?.[1];
    return { answers: [{ question: 1, answer: answers.letter ?? right }] } as never;
  });
}
const asked = () => vi.mocked(generateJson).mock.calls.map(([request]) => request.task);
beforeEach(() => {
  vi.mocked(generateJson).mockReset();
});

describe('a lesson about a function', () => {
  it('runs the function itself when it can', async () => {
    answerWith({});
    const lesson = await writeLogicLesson(await contentOf(TALLY), context);
    expect(lesson).toMatchObject({ status: 'COMPLETED', title: written.title, patterns: ['counting'] });
    expect(lesson.logic!.demo!.origin).toBe('own');
    expect(lesson.logic!.demo!.run.samples.map((s) => s.trace.outcome)).toMatchObject([{ kind: 'value', text: '{ tea: 1 }' }, { kind: 'value', text: '{ tea: 2, milk: 1 }' }]);
    expect(asked()).toEqual(['logic-lesson', 'check-quiz']);
  });

  it('asks what the code does, which idea it is, and why', async () => {
    answerWith({});
    const { quizzes } = await writeLogicLesson(await contentOf(TALLY), context);
    expect(quizzes[0]).toMatchObject({ type: 'SPOT_PATTERN', pattern: 'counting' });
    expect(quizzes.find((q) => q.type === 'WHY')).toMatchObject({ correctAnswer: question.right });
    expect(quizzes.length).toBeGreaterThanOrEqual(5);
    for (const quiz of quizzes) {
      expect(quiz.options).toContain(quiz.correctAnswer);
      expect(new Set(quiz.options).size).toBe(quiz.options.length);
      expect(quiz.details.notes).toHaveLength(quiz.options.length);
    }
  });

  it('comes with a bug to find, for later', async () => {
    answerWith({});
    const { quizzes, logic } = await writeLogicLesson(await contentOf(TALLY), context);
    const bug = quizzes.at(-1)!;
    const { code, samples } = logic!.demo!.run;
    expect(bug).toMatchObject({ type: 'FIND_BUG', pattern: 'counting', details: { optionsAreCode: true, line: null, seeAt: null } });
    expect(bug.codeContext).not.toBe(code);
    expect(bug.codeContext!.split('\n')).toHaveLength(code.split('\n').length);
    const { call, expected, actual } = bug.details.symptom!;
    expect(samples.find((s) => s.call === call)!.trace.outcome.text).toBe(expected);
    expect(actual.text).not.toBe(expected);
    // The rest are about the code as it is
    for (const { type, codeContext, details } of quizzes.slice(0, -1)) {
      expect(details.symptom).toBeUndefined();
      if (type !== 'SPOT_PATTERN' && type !== 'WHY') expect(codeContext).toBe(code);
    }
  });

  it('believes the AI when it says that an idea isn’t there, and doesn’t ask about it', async () => {
    answerWith({ lesson: { idea: 'early-exit', notThere: ['counting'] } });
    const lesson = await writeLogicLesson(await contentOf(TALLY), context);
    expect(lesson.patterns).toEqual(['early-exit']);
    expect(lesson.logic!.target.patterns).toEqual([]);
    expect(lesson.quizzes.map((q) => q.type)).not.toContain('SPOT_PATTERN');
  });

  it('keeps to what was recognized when the AI only names something else', async () => {
    answerWith({ lesson: { idea: 'early-exit' } });
    expect((await writeLogicLesson(await contentOf(TALLY), context)).patterns).toEqual(['counting']);
    answerWith({ lesson: { idea: 'something-made-up', notThere: ['nonsense'] } });
    expect((await writeLogicLesson(await contentOf(TALLY), context)).patterns).toEqual(['counting']);
  });

  it('leaves out a question that the check answers differently', async () => {
    answerWith({ letter: '?' });
    const { quizzes } = await writeLogicLesson(await contentOf(TALLY), context);
    expect(quizzes.map((q) => q.type)).not.toContain('WHY');
  });

  it('keeps steps in order and within the code', async () => {
    const step = { title: 'Step', text: 'Something happens.' };
    answerWith({ lesson: { steps: [{ from: 3, to: 99, ...step }, { from: 1, to: 3, ...step }, { from: 2, to: 2, ...step }, { from: 5, to: 6, title: 'Empty', text: ' ' }] } });
    const { logic } = await writeLogicLesson(await contentOf(TALLY), context);
    expect(logic!.steps.map((s) => [s.from, s.to])).toEqual([[1, 3], [4, 7]]);
  });
});

describe('a function that deals with something that breaks real apps', () => {
  const calls = [{ call: "readNote(1, 'ana', { 1: { owner: 'ana', text: 'Milk' } })", shows: 'Their own' }, { call: "readNote(1, 'ana', { 1: { owner: 'bo', text: 'Bread' } })", shows: 'Somebody else’s' }];

  it('gets a question about what happens without the lines that do it', async () => {
    answerWith({ lesson: { idea: 'owner-check', demo: { code: '', calls } } });
    const { logic, patterns, quizzes } = await writeLogicLesson(await contentOf(READ_NOTE), context);
    expect(patterns[0]).toBe('owner-check');
    expect(logic!.demo!.origin).toBe('own');
    const whatIf = quizzes.find((q) => q.type === 'WHAT_IF')!;
    expect(whatIf.question).toContain('Someone deletes lines 4 to 6, the whole `if (note.owner !== user)`.');
    expect(whatIf.correctAnswer).toBe('"Bread"');
  });

  it('gets that question from the library as well', async () => {
    const { quizzes } = await basicLogicLesson(await contentOf(READ_NOTE));
    expect(quizzes.map((q) => q.type)).toEqual(['SPOT_PATTERN', 'PREDICT_OUTPUT', 'NEXT_LINE', 'WHAT_IF']);
  });

  it('isn’t told that it leaves out something else, which nobody can be sure of', async () => {
    const [spot] = (await basicLogicLesson(await contentOf(READ_NOTE))).quizzes;
    const risks = PATTERNS.filter((p) => p.family === 'apps').map((p) => p.name);
    expect(spot!.options.filter((option) => risks.includes(option))).toEqual([spot!.correctAnswer]);
  });
});

describe('a function that can’t be run as it is', () => {
  const rewrite = {
    code: 'function tally(votes) {\n  const counts = {};\n  for (const vote of votes) {\n    counts[vote] = (counts[vote] ?? 0) + 1;\n  }\n  return counts;\n}',
    calls: [{ call: "tally(['ana', 'ana'])", shows: 'Two for one' }],
  };
  const broken = { code: 'function tally(votes) {\n  return votes.length > missing;\n}', calls: [{ call: 'tally([1])', shows: 'Nothing' }] };

  it('gets a small version of it', async () => {
    answerWith({ lesson: { demo: rewrite } });
    const { logic, quizzes } = await writeLogicLesson(await contentOf(NEEDS_DATABASE), context);
    expect(logic!.demo!.origin).toBe('rewrite');
    expect(quizzes.at(-1)!.type).toBe('FIND_BUG');
    expect(asked()).not.toContain('fix-example');
  });

  it('has the AI repair one that doesn’t work, once', async () => {
    answerWith({ lesson: { demo: broken }, fixed: rewrite });
    const { logic } = await writeLogicLesson(await contentOf(NEEDS_DATABASE), context);
    expect(logic!.demo!.origin).toBe('rewrite');
    const repair = vi.mocked(generateJson).mock.calls.find(([r]) => r.task === 'fix-example')![0];
    expect(repair.input).toContain("'missing' is not defined");
  });

  it('falls back on the library’s example when that doesn’t work either', async () => {
    answerWith({ lesson: { demo: broken }, fixed: broken });
    const { logic, quizzes } = await writeLogicLesson(await contentOf(NEEDS_DATABASE), context);
    expect(logic!.demo!.origin).toBe('example');
    expect(asked().filter((task) => task === 'fix-example')).toHaveLength(1);
    expect(quizzes.length).toBeGreaterThanOrEqual(4);
  });

  it('has no bug to find next to that example, whatever the idea is', async () => {
    const { target } = await contentOf(NEEDS_DATABASE);
    for (const idea of PATTERNS) {
      const quizzes = await quizFrom({ target }, { origin: 'example', run: exampleOf(idea.id).run }, idea);
      expect(quizzes.length, idea.id).toBeGreaterThanOrEqual(1);
      expect(quizzes.map((q) => q.type), idea.id).not.toContain('FIND_BUG');
    }
  });
});

describe('without AI', () => {
  it('passes the problem on, so that a simpler lesson can be written', async () => {
    vi.mocked(generateJson).mockRejectedValue(new AIError('budget', 'Nothing left'));
    await expect(writeLogicLesson(await contentOf(TALLY), context)).rejects.toMatchObject({ problem: 'budget' });
  });

  it('teaches the idea with the library’s example and questions', async () => {
    const lesson = await basicLogicLesson(await contentOf(NEEDS_DATABASE));
    expect(lesson.status).toBe('PARTIAL');
    expect(lesson.patterns[0]).toBe('counting');
    expect(lesson.summary).toMatch(/^This function \w+/);
    expect(lesson.logic!.demo!.origin).toBe('example');
    expect(lesson.logic!.steps[0]).toMatchObject({ from: 4, to: 4 });
    expect(lesson.quizzes.length).toBeGreaterThanOrEqual(3);
    expect(lesson.quizzes.map((q) => q.type)).not.toContain('FIND_BUG');
    expect(generateJson).not.toHaveBeenCalled();
  });
});
