import { describe, expect, it } from 'vitest';
import { withoutGuards } from './guards';
import { patternById } from './patterns/catalogue';

const READ_NOTE = `export function readNote(id: number, user: string) {
  const note = notes[id];
  if (!note) return null;
  if (note.owner !== user) {
    return null;
  }
  return note.text;
}`;

const guardsIn = (code: string) => withoutGuards({ code, language: 'typescript' });

describe('lines that keep something from going wrong', () => {
  it('are taken out one at a time, the surest one first', async () => {
    expect((await guardsIn(READ_NOTE)).map((e) => e.before)).toEqual(['if (note.owner !== user)', 'if (!note) return null;']);
  });

  it('go as a whole, and the lines below keep their numbers', async () => {
    const [ownerCheck] = await guardsIn(READ_NOTE);
    expect(ownerCheck).toMatchObject({ kind: 'missing', line: 4, to: 6, after: '' });
    const left = ownerCheck!.code.split('\n').map((line) => line.trim());
    expect(left.slice(2)).toEqual(['if (!note) return null;', '', '', '', 'return note.text;', '}']);
  });

  it.each(['owner-check', 'race-condition', 'idempotency', 'error-handling', 'missing-values'] as const)('are found in the example: %s', async (id) => {
    const { code, mistake } = patternById(id).example;
    const guards = await withoutGuards({ code, language: 'javascript' });
    expect(guards.map((e) => e.before)).toContain(mistake!.line);
  });

  it('stay if the rest of the code needs them', async () => {
    // Without the query there’s nothing to file under its id
    expect(await guardsIn(patternById('batch-loading').example.code)).toEqual([]);
    const elsewhere = READ_NOTE.replace('  }\n  return', '  } else {\n    seen.add(id);\n  }\n  return');
    expect((await guardsIn(elsewhere)).map((e) => e.line)).toEqual([3]);
  });

  it('are nowhere in code that has nothing to look out for', async () => {
    expect(await guardsIn('function double(n: number) {\n  return n * 2;\n}')).toEqual([]);
  });
});
