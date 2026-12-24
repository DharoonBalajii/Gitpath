import { describe, expect, it } from 'vitest';
import { lineRuns, splitFilename } from './code';
import { conceptName } from './concepts';
import { isCorrectOption } from './quiz';

describe('isCorrectOption', () => {
  it('matches the full text, ignoring outer spaces', () => {
    expect(isCorrectOption('A job queue ', 'A job queue')).toBe(true);
    expect(isCorrectOption('A database', 'A job queue')).toBe(false);
  });

  it('accepts a bare letter for lettered options', () => {
    expect(isCorrectOption('B) A job queue', 'B')).toBe(true);
    expect(isCorrectOption('B. A job queue', 'B')).toBe(true);
    expect(isCorrectOption('A) A database', 'B')).toBe(false);
  });

  it('does not match a letter that only starts a word', () => {
    expect(isCorrectOption('Because it is slow', 'B')).toBe(false);
  });
});

describe('lineRuns', () => {
  it('joins neighbouring lines and keeps gaps', () => {
    expect(lineRuns([2, 3, 7])).toEqual([{ from: 2, to: 3 }, { from: 7, to: 7 }]);
  });

  it('sorts and removes repeats', () => {
    expect(lineRuns([5, 4, 5])).toEqual([{ from: 4, to: 5 }]);
  });

  it('handles no lines', () => {
    expect(lineRuns([])).toEqual([]);
  });
});

describe('splitFilename', () => {
  it('reads the line a snippet starts on', () => {
    expect(splitFilename('lib/cart.ts:40')).toEqual({ path: 'lib/cart.ts', line: 40 });
    expect(splitFilename('lib/cart.ts')).toEqual({ path: 'lib/cart.ts', line: 1 });
    expect(splitFilename('')).toEqual({ path: '', line: 1 });
  });
});

describe('conceptName', () => {
  it('uses sentence case', () => {
    expect(conceptName('job-queue')).toBe('Job queue');
    expect(conceptName('modular_architecture')).toBe('Modular architecture');
  });

  it('keeps names spelled the way they should be', () => {
    expect(conceptName('rest-api')).toBe('REST API');
    expect(conceptName('nextjs-api-routes')).toBe('Next.js API routes');
    expect(conceptName('ci-cd')).toBe('CI CD');
  });

  it('copes with an empty slug', () => {
    expect(conceptName('')).toBe('');
  });
});
