import { describe, expect, it, vi } from 'vitest';
import { PATTERNS, type PatternId } from '../logic/patterns/catalogue';
import type { KnownIdea } from './ideas';
import { newQuestions, practiceFor } from './practice';
import { findQuestion, fromQuiz, libraryQuestions, toPublic } from './questions';

const { findQuiz, findFinished, findDue } = vi.hoisted(() => ({ findQuiz: vi.fn(), findFinished: vi.fn(), findDue: vi.fn() }));
vi.mock('../db/client', () => ({
  db: {
    quiz: { findUnique: findQuiz },
    userProgress: { findMany: findFinished },
    reviewItem: { findMany: findDue, count: async () => 0 },
  },
}));

const quiz = {
  id: 'abc', lessonId: 'lesson', type: 'WHAT_IF' as const, question: 'What now?', options: ['1', '2'], correctAnswer: '2',
  explanation: 'Because it is.', codeContext: 'f()', difficulty: 'BEGINNER' as const, xpReward: 10, order: 1, pattern: 'counting',
  details: { notes: ['Too few', null], optionsAreCode: true, call: null, line: 3, seeAt: { sample: 0, step: 4 } },
};

const lesson = { conceptsCovered: [], logic: { target: { language: 'python' }, demo: { run: { language: 'javascript' } } } };

const symptom = { call: 'total([1, 2])', expected: '3', actual: { kind: 'value' as const, text: '2' } };
/** The one about a mistake in the code of a lesson */
const bug = {
  ...quiz, id: 'bug', type: 'FIND_BUG' as const, options: ['Line 2: a = b;', 'Line 3: b++;'], correctAnswer: 'Line 2: a = b;', codeContext: 'a = b;',
  details: { notes: [null, 'Not here.'], optionsAreCode: true, call: null, line: null, seeAt: null, symptom },
};

describe('finding a question', () => {
  it('works for every question in the library', async () => {
    for (const { id } of PATTERNS) {
      const questions = libraryQuestions(id);
      expect(questions.length).toBeGreaterThanOrEqual(2);
      for (const question of questions) {
        expect(question.options).toContain(question.answer);
        expect(await findQuestion(question.key, null)).toEqual(question);
      }
    }
  });

  it.each(['p:nothing:PREDICT_OUTPUT', 'p:counting:NOTHING', 'p:counting', 'x:1', '', 'p:__proto__:x'])('finds nothing for "%s"', async (key) => {
    expect(await findQuestion(key, 'ana')).toBeNull();
  });

  it('only looks in projects that the person may see', async () => {
    findQuiz.mockResolvedValue({ ...quiz, lesson: { conceptsCovered: ['x'], logic: null } });
    expect(await findQuestion('q:abc', null)).toBeNull();
    expect(findQuiz).not.toHaveBeenCalled();
    expect(await findQuestion('q:abc', 'ana')).toMatchObject({ key: 'q:abc', answer: '2', concepts: ['x'] });
    expect(JSON.stringify(findQuiz.mock.calls[0])).toContain('"OR":[{"isPrivate":false},{"userId":"ana"}]');
  });

  it('understands older questions, whose answer may be just a letter', () => {
    const old = fromQuiz({ ...quiz, type: 'MULTIPLE_CHOICE', options: ['A) One', 'B) Two'], correctAnswer: 'B', details: null, pattern: null }, lesson);
    expect(old).toMatchObject({ answer: 'B) Two', notes: [], line: null, pattern: null });
  });
});

describe('the language of the code next to a question', () => {
  it('is that of the project for questions about the function itself', () => {
    expect(fromQuiz({ ...quiz, type: 'SPOT_PATTERN' }, lesson).language).toBe('python');
    expect(fromQuiz({ ...quiz, type: 'WHY' }, lesson).language).toBe('python');
  });

  it('is that of the example for questions about what was run', () => {
    expect(fromQuiz(quiz, lesson).language).toBe('javascript');
    expect(fromQuiz(quiz, { conceptsCovered: [], logic: null }).language).toBe('typescript');
  });
});

describe('what the browser gets', () => {
  it('doesn’t give the answer away', () => {
    const sent = toPublic(fromQuiz(quiz, lesson));
    for (const secret of ['answer', 'notes', 'explanation', 'seeAt', 'pattern', 'concepts', 'quizId']) expect(sent).not.toHaveProperty(secret);
    expect(sent).toMatchObject({ question: 'What now?', options: ['1', '2'], line: 3 });
  });

  it('is the code with the mistake when there’s a bug to find, and nothing about where', () => {
    expect(toPublic(fromQuiz(bug, lesson))).toMatchObject({ code: 'a = b;', language: 'javascript', symptom, line: null });
    for (const { id } of PATTERNS) {
      const question = libraryQuestions(id).find((q) => q.type === 'FIND_BUG')!;
      const right = libraryQuestions(id)[0]!.code!;
      const sent = toPublic(question);
      expect(sent.code, id).not.toBe(right);
      expect(sent, id).toMatchObject({ line: null, symptom: { expected: expect.any(String) } });
      // The step player runs the right code
      expect(question.seeAt, id).toBeNull();
      const [fixed] = right.split('\n').filter((line, i) => line !== sent.code!.split('\n')[i]);
      expect(JSON.stringify(sent), id).not.toContain(JSON.stringify(fixed!.trim()).slice(1, -1));
    }
  });
});

describe('new questions to practise', () => {
  const ideas = (known: Partial<Record<PatternId, Partial<KnownIdea>>>) =>
    new Map(PATTERNS.map(({ id }) => [id, { id, score: 0.25, level: 0 as const, usedIn: null, missed: false, lessons: [], ...known[id] }]));

  it('are about their own code first, weakest idea first', () => {
    const picked = newQuestions(ideas({ stack: { usedIn: 'a', score: 0.6 }, queue: { usedIn: 'b', score: 0.2 }, retry: { usedIn: 'c', level: 3 } }), new Set(), 3);
    expect(picked.map((q) => q.pattern)).toEqual(['queue', 'stack', 'running-total']);
  });

  it('don’t repeat what they have seen', () => {
    const seen = new Set(libraryQuestions('running-total').map((q) => q.key));
    expect(newQuestions(ideas({}), seen, 2).map((q) => q.pattern)).toEqual(['best-so-far', 'counting']);
  });

  it('have a bug to find every third time', () => {
    const picked = newQuestions(ideas({}), new Set(), 6);
    expect(picked.map((q) => q.type === 'FIND_BUG')).toEqual([false, true, false, false, true, false]);
    expect(new Set(picked.map((q) => q.pattern)).size).toBe(6);
  });

  it('are something else when they have found every bug, and bugs when that’s all there is', () => {
    const [found, rest] = [true, false].map(
      (isBug) => new Set(PATTERNS.flatMap(({ id }) => libraryQuestions(id)).filter((q) => (q.type === 'FIND_BUG') === isBug).map((q) => q.key)),
    );
    expect(newQuestions(ideas({}), found!, 3).map((q) => q.type)).not.toContain('FIND_BUG');
    expect(newQuestions(ideas({}), rest!, 3).map((q) => q.type)).toEqual(['FIND_BUG', 'FIND_BUG', 'FIND_BUG']);
  });

  it('have the bugs in their own code first', async () => {
    findDue.mockResolvedValue([]);
    findFinished.mockResolvedValue([{ lesson: { ...lesson, quizzes: [bug] } }]);
    const { questions } = await practiceFor('ana', ideas({}));
    const bugs = questions.filter((q) => q.type === 'FIND_BUG').map((q) => q.key);
    expect(bugs).toEqual(['q:bug', expect.stringMatching(/^p:/)]);
    expect(questions).toHaveLength(6);
    // Of lessons that they have finished and may still see, and no question twice
    const { where } = findFinished.mock.calls[0]![0];
    expect(where).toMatchObject({ userId: 'ana', status: 'COMPLETED', lesson: { quizzes: { some: { reviews: { none: { userId: 'ana' } } } } } });
    expect(JSON.stringify(where)).toContain('"OR":[{"isPrivate":false},{"userId":"ana"}]');
  });

  it('wait until there’s room for them', async () => {
    findFinished.mockClear();
    findDue.mockResolvedValue(['PREDICT_OUTPUT', 'FIND_BUG'].map((kind) => ({ key: `p:counting:${kind}` })));
    const { questions, reviews } = await practiceFor('ana', ideas({}), 2);
    expect(reviews).toBe(2);
    expect(questions.map((q) => q.key)).toEqual(['p:counting:PREDICT_OUTPUT', 'p:counting:FIND_BUG']);
    expect(findFinished).not.toHaveBeenCalled();
  });
});
