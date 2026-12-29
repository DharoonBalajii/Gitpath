import { describe, expect, it } from 'vitest';
import { asCode, lineRuns, splitCode } from './code';

describe('code in the middle of a text', () => {
  it('finds what’s between backticks', () => {
    expect(splitCode('No code here')).toEqual(['No code here']);
    expect(splitCode('`i` goes from `0` to `3`.')).toEqual(['', 'i', ' goes from ', '0', ' to ', '3', '.']);
    expect(splitCode('It splits at ` ` and `,`')).toEqual(['It splits at ', ' ', ' and ', ',', '']);
  });

  it('leaves a backtick alone that nothing goes with', () => {
    expect(splitCode('A ` on its own')).toEqual(['A ` on its own']);
    expect(splitCode('')).toEqual(['']);
  });

  it.each(['total', 'return `${minutes} min ago`;', '`a`', 'items.join(``)', 'x = `${y}`', '{ a: 1 }'])('gets %s back as it was', (code) => {
    expect(splitCode(`Line 2 should be ${asCode(code)}.`)).toEqual(['Line 2 should be ', code, '.']);
    expect(splitCode(`${asCode(code)} or ${asCode(code)}`)).toEqual(['', code, ' or ', code, '']);
    expect(splitCode(`${asCode('i')} and ${asCode(code)} and ${asCode('j')}`)).toEqual(['', 'i', ' and ', code, ' and ', 'j', '']);
  });
});

describe('lineRuns', () => {
  it('puts lines next to each other together', () => {
    expect(lineRuns([3, 2, 7, 3])).toEqual([{ from: 2, to: 3 }, { from: 7, to: 7 }]);
  });
});
