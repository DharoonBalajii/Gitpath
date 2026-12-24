import { describe, expect, it } from 'vitest';
import { asList, isUnwritten, readDecisions, readSnippets, withoutTitle } from './lesson-content';

describe('asList', () => {
  it('keeps a proper list as it is', () => {
    expect(asList(['one', 'two'])).toEqual(['one', 'two']);
  });

  it('accepts one sentence where a list was expected', () => {
    expect(asList('Adds a dependency.')).toEqual(['Adds a dependency.']);
  });

  it('turns quiz options like true and 42 into text', () => {
    expect(asList([true, false, 42])).toEqual(['true', 'false', '42']);
  });

  it('drops blanks and anything that is not text', () => {
    expect(asList(['', '  ', null, { a: 1 }, 'kept'])).toEqual(['kept']);
    expect(asList(null)).toEqual([]);
    expect(asList(undefined)).toEqual([]);
  });
});

describe('readSnippets', () => {
  it('copes with a null highlight', () => {
    expect(readSnippets([{ code: 'a', highlight: null }])).toEqual([
      { filename: '', language: '', code: 'a', highlight: [], explanation: '' },
    ]);
  });

  it('keeps only whole line numbers', () => {
    expect(readSnippets([{ code: 'a', highlight: [1, '2', 3.5, 4] }])[0]!.highlight).toEqual([1, 4]);
  });

  it('skips snippets with no code', () => {
    expect(readSnippets([{ filename: 'x.ts' }, { code: '  ' }, null, 'text'])).toEqual([]);
    expect(readSnippets(null)).toEqual([]);
  });
});

describe('readDecisions', () => {
  it('accepts trade-offs written as one sentence', () => {
    const [decision] = readDecisions([
      { decision: 'Use a queue', rationale: 'It is slow work', alternatives: ['Do it inline'], tradeoffs: 'More parts.' },
    ]);
    expect(decision).toEqual({
      decision: 'Use a queue',
      rationale: 'It is slow work',
      alternatives: ['Do it inline'],
      tradeoffs: ['More parts.'],
    });
  });

  it('skips entries with no decision', () => {
    expect(readDecisions([{ rationale: 'Because' }, null])).toEqual([]);
    expect(readDecisions('text')).toEqual([]);
  });
});

describe('isUnwritten', () => {
  it('spots the stand-in the generator leaves', () => {
    expect(isUnwritten('# Title\n\nText\n\n*Detailed content is being generated...*')).toBe(true);
    expect(isUnwritten('A real explanation.')).toBe(false);
  });
});

describe('withoutTitle', () => {
  it('drops a first heading that repeats the title', () => {
    expect(withoutTitle('# My Lesson\n\nText', 'My lesson')).toBe('Text');
    expect(withoutTitle('# My lesson', 'My lesson')).toBe('');
  });

  it('keeps any other heading', () => {
    expect(withoutTitle('# Background\n\nText', 'My lesson')).toBe('# Background\n\nText');
    expect(withoutTitle('Text\n\n# My lesson', 'My lesson')).toBe('Text\n\n# My lesson');
  });
});
