import { describe, expect, it, vi } from 'vitest';
import { PATTERNS, type PatternId } from '../logic/patterns/catalogue';
import type { KnownIdea } from './ideas';
import { newQuestions } from './practice';
import { findQuestion, fromQuiz, libraryQuestions, toPublic } from './questions';

const findQuiz = vi.hoisted(() => vi.fn());
vi.mock('../db/client', () => ({ db: { quiz: { findUnique: findQuiz } } }));

const quiz = {
  id: 'abc', lessonId: 'lesson', type: 'WHAT_IF' as const, question: 'What now?', options: ['1', '2'], correctAnswer: '2',
  explanation: 'Because it is.', codeContext: 'f()', difficulty: 'BEGINNER' as const, xpReward: 10, order: 1, pattern: 'counting',
  details: { notes: ['Too few', null], optionsAreCode: true, call: null, line: 3, seeAt: { sample: 0, step: 4 } },
};

const lesson = { conceptsCovered: [], logic: { target: { language: 'python' }, demo: { run: { language: 'javascript' } } } };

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
});
