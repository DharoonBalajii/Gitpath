import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { writeEntries } from '../logic/patterns/build';
import { makeRunnable } from '../logic/run/probe';
import { run } from '../logic/run/sandbox';
import { buildDemo } from './build';
import { fileLesson } from './file-lesson';
import { logicLesson } from './logic-lesson';
import saved from './logic-lesson.json';
import { quizForVisitors } from './quiz';

vi.mock('../db/client', () => ({ db: {} }));

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const { target, steps } = logicLesson.content;

describe('the example lesson about a function', () => {
  it('is about the function as it is now. If this fails, run `pnpm patterns:build`', async () => {
    expect(writeEntries(saved)).toBe(writeEntries(await buildDemo()));
  });

  it('explains lines that are there, in order', () => {
    expect(steps.map((s) => s.from)).toEqual([...steps.map((s) => s.from)].sort((a, b) => a - b));
    expect(Math.max(...steps.map((s) => s.to))).toBeLessThanOrEqual(target.code.split('\n').length);
  });

  it('says the truth about what breaks it', async () => {
    const without = async (part: string, instead: string, call: string) => {
      expect(target.code).toContain(part);
      return (await run(makeRunnable(target.code.replace(part, instead)).probed, call)).outcome;
    };
    const SORT = '.sort((a, b) => a - b)';
    expect(await without(SORT, '', 'lineRuns([3, 1, 2])')).toMatchObject({ text: '[{ from: 3, to: 3 }, { from: 1, to: 2 }]' });
    expect(await without(SORT, '.sort()', 'lineRuns([9, 10])')).toMatchObject({ text: '[{ from: 10, to: 10 }, { from: 9, to: 9 }]' });
    expect(await without('last && ', '', 'lineRuns([1])')).toMatchObject({ kind: 'error' });
  });
});

describe('the example lesson about files', () => {
  it.each(fileLesson.codeSnippets.map((s) => [s.filename, s.code] as const))('shows code that is really in %s', (path, code) => {
    const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
    expect(plain(read(path))).toContain(plain(code));
  });

  it('names files that exist', () => {
    for (const path of fileLesson.relatedFiles) expect(() => read(path)).not.toThrow();
  });
});

describe('quizzes for visitors', () => {
  it.each([
    ['function', quizForVisitors(logicLesson.quizzes, logicLesson.content)],
    ['files', quizForVisitors(fileLesson.quizzes)],
  ])('has the answer to every question about the %s among its options', (_, { questions, answers }) => {
    expect(questions.length).toBeGreaterThanOrEqual(3);
    for (const { key, options } of questions) {
      expect(options).toContain(answers[key]!.answer);
      expect(new Set(options).size).toBe(options.length);
    }
  });
});
