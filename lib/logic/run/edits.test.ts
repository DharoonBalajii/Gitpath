import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../patterns/catalogue';
import { possibleEdits, type EditKind } from './edits';
import { makeRunnable } from './probe';

/** What a line of a function becomes with each mistake of a kind */
const withMistakes = (kind: EditKind, line: string) =>
  possibleEdits(`function f(a, b, list, text) {\n  ${line}\n}`, 'javascript', [kind]).map((edit) => edit.after);

describe('mistakes to make in code', () => {
  it.each<[EditKind, string, string]>([
    ['boundary', 'return a <= b;', 'return a < b;'],
    ['boundary', 'return (a - 1) * b;', 'return a * b;'],
    ['boundary', 'return(a - 1);', 'return(a);'],
    ['swap', 'a += b;', 'a = b;'],
    ['missing', 'list.push(a);', ''],
    ['slip', 'const rows = await load(a);', 'const rows = load(a);'],
    ['slip', 'return (await load(a)).rows;', 'return load(a).rows;'],
    ['slip', 'const copy = [...list];', 'const copy = list;'],
    ['slip', 'list.push(...a);', 'list.push(a);'],
    ['slip', 'return { ...a, ...b };', 'return { ...b, ...a };'],
    ['slip', "return a ? 'day' : 'days';", "return a ? 'days' : 'day';"],
    ['slip', 'return list[a][b];', 'return list[b][a];'],
    ['slip', 'list.sort((x, y) => x.due - y.due);', 'list.sort((x, y) => y.due - x.due);'],
    ['slip', 'list.sort((x, y) => x.localeCompare(y));', 'list.sort((x, y) => y.localeCompare(x));'],
    ['slip', 'a += b.price * b.quantity;', 'a += b.price;'],
    ['slip', 'text = text + a;', 'text = a + text;'],
    ['slip', 'list.set(a, b);', 'list.set(b, a);'],
    ['slip', 'return Object.keys(a);', 'return Object.values(a);'],
    ['slip', "return (text ?? '').trim();", "return text ?? '';"],
    ['slip', 'setTimeout(() => save(a), 100);', 'setTimeout(save(a), 100);'],
    ['slip', 'return a ?? 0;', 'return a ?? 1;'],
    ['opposite', 'if (a) return;', 'if (!a) return;'],
    ['opposite', 'if (!a) return;', 'if (a) return;'],
    ['opposite', 'if (!(await isOpen(a))) return;', 'if (await isOpen(a)) return;'],
    ['opposite', 'if (a < b) return;', 'if (a > b) return;'],
    ['opposite', 'return list.filter((x) => x.done);', 'return list.filter((x) => !x.done);'],
  ])('%s: %s', (kind, line, after) => {
    expect(withMistakes(kind, line)).toEqual([after]);
  });

  it('uses what something was made from', () => {
    const code = 'function f(items) {\n  const cheap = items.filter((i) => i.price < 10);\n  return cheap.length;\n}';
    expect(possibleEdits(code, 'javascript', ['slip'])).toMatchObject([{ line: 3, before: 'return cheap.length;', after: 'return items.length;' }]);
  });

  it.each<[EditKind, string]>([
    // It would stand out: nobody writes `.map((x) => x)`
    ['slip', 'return list.map((x) => x.trim());'],
    // The loop would never start, or never end
    ['opposite', 'while (a < b) a++;'],
    ['opposite', 'return list.map((x) => x.done);'],
    ['slip', 'return a.due - b.due;'],
  ])('makes no %s in: %s', (kind, line) => {
    expect(withMistakes(kind, line)).toEqual([]);
  });

  it('only makes the simplest kinds unless it’s asked for more', () => {
    const code = 'function f(a, b) {\n  if (a) b += 1;\n  return a < b;\n}';
    expect(new Set(possibleEdits(code).map((edit) => edit.kind))).toEqual(new Set(['boundary', 'swap', 'missing']));
  });

  it.each(PATTERNS.map((p) => [p.id, p.example.code] as const))('leaves code that can still be read, with one line changed: %s', (_, code) => {
    const lines = code.split('\n');
    for (const edit of possibleEdits(code, 'javascript', ['boundary', 'swap', 'slip', 'opposite', 'nudge'])) {
      const changed = edit.code.split('\n');
      expect(changed.flatMap((line, i) => (line === lines[i] ? [] : [i + 1]))).toEqual([edit.line]);
      expect(changed[edit.line - 1]!.trim()).toBe(edit.after);
      expect(() => makeRunnable(edit.code, 'javascript'), edit.after).not.toThrow();
    }
  });
});
