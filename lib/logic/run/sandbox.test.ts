import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../patterns/catalogue';
import { addProbes, makeRunnable } from './probe';
import { run } from './sandbox';

const follow = (code: string, call: string) => run(makeRunnable(code).probed, call);

describe('running code', () => {
  it('gives the value a call comes to, written the way people write it', async () => {
    const { outcome } = await follow('const pair = (a, b) => ({ a, list: [b, "x"], when: new Map([["k", 1]]) });', 'pair(1, null)');
    expect(outcome).toEqual({ kind: 'value', text: '{ a: 1, list: [null, "x"], when: Map { "k" → 1 } }' });
  });

  it('follows every line, with the variables that changed', async () => {
    const { steps } = await follow('function sum(list) {\n  let total = 0;\n  for (const n of list) {\n    total += n;\n  }\n  return total;\n}', 'sum([2, 3])');
    expect(steps.filter((s) => s.line === 4).map((s) => s.vars)).toEqual([{ total: '2' }, { total: '5' }]);
    expect(steps.at(-1)).toMatchObject({ kind: 'return', line: 6, value: '5' });
  });

  it('strips types, and keeps line numbers', async () => {
    const { steps, outcome } = await follow('interface A {\n  n: number;\n}\n\nexport function read(a: A): number {\n  return a.n;\n}', 'read({ n: 4 })');
    expect(outcome.text).toBe('4');
    expect(steps.at(-1)?.line).toBe(6);
  });

  it('waits for promises and timers without taking that long', async () => {
    const before = Date.now();
    const { outcome } = await follow(
      'async function slow() {\n  await new Promise((done) => setTimeout(done, 60_000));\n  return Date.now();\n}',
      'const start = Date.now(); slow().then((end) => end - start)',
    );
    expect(outcome.text).toBe('60000');
    expect(Date.now() - before).toBeLessThan(2_000);
  });

  it('says what went wrong', async () => {
    const { outcome } = await follow('function first(list) {\n  return list[0].name;\n}', 'first([])');
    expect(outcome.kind).toBe('error');
    expect(outcome.text).toContain('cannot read property');
  });
});

describe('code that misbehaves', () => {
  it('stops a loop that never ends', async () => {
    const { outcome } = await follow('function spin() {\n  while (true) {}\n}', 'spin()');
    expect(outcome.kind).toBe('stopped');
  });

  it('stops a function that keeps calling itself', async () => {
    const { outcome } = await follow('function down(n) {\n  return down(n + 1);\n}', 'down(0)');
    expect(outcome.kind).toBe('stopped');
  });

  it('stops code that wants too much memory, and still works afterwards', async () => {
    const { outcome } = await follow('function hoard() {\n  const all = [];\n  for (let i = 0; i < 1e9; i++) all.push(new Array(1e6).fill(i));\n  return all.length;\n}', 'hoard()');
    expect(outcome.kind).not.toBe('value');
    expect((await follow('const ok = () => "fine";', 'ok()')).outcome.text).toBe('"fine"');
  });

  it.each(['process', 'require', 'fetch', 'XMLHttpRequest', 'document', 'WebSocket', 'importScripts'])('has no %s', async (name) => {
    const { outcome } = await follow(`const look = () => typeof ${name};`, 'look()');
    expect(outcome.text).toBe('"undefined"');
  });

  it('keeps one run away from the next', async () => {
    await follow('const leave = () => { globalThis.left = 1; Array.prototype.push = null; return 1; };', 'leave()');
    const { outcome } = await follow('const look = () => { const list = []; list.push(typeof left); return list; };', 'look()');
    expect(outcome.text).toBe('["undefined"]');
  });
});

describe('probes', () => {
  // The whole idea rests on this: what people see is what the code really does
  it.each(PATTERNS.map((p) => [p.id, p] as const))('leave what %s does alone', async (_, { example }) => {
    const { probed } = makeRunnable(example.code, 'javascript');
    for (const { call } of example.samples) {
      const trace = await run(probed, call);
      expect(trace.outcome).toEqual((await run(example.code, call)).outcome);
      const { starts, callers, ...rest } = await run(addProbes(example.code, 'javascript', true), call);
      expect(rest).toEqual(trace);
      expect(starts?.length).toBeGreaterThan(0);
      expect(callers).toHaveLength(trace.calls.length);
    }
  });

  it('can also say when lines start, even if an error ends one halfway', async () => {
    const code = 'function read(text) {\n  try {\n    return JSON.parse(text);\n  } catch {\n    return null;\n  }\n}';
    const { steps, starts } = await run(addProbes(code, 'javascript', true), 'read("{")');
    expect(steps.map((s) => s.line)).not.toContain(3);
    expect(starts?.map((s) => s.line)).toEqual([2, 3, 5]);
  });

  it('can also say when the pieces of a longer statement start', async () => {
    const code = 'function big(list) {\n  return list\n    .filter((n) => n > 2)\n    .map((n) => n * 2);\n}';
    const { starts } = await run(addProbes(code, 'javascript', true), 'big([1, 3])');
    expect(starts).toMatchObject([
      { line: 2, to: 4, isPart: false },
      { line: 3, to: 3, isPart: true },
      { line: 4, to: 4, isPart: true },
    ]);
  });

  it('can also say which call made another, even if several wait at the same time', async () => {
    const code = `async function load(id) {
  return ' name ' + id;
}
function tidy(name) {
  return name.trim();
}
function loadAll(ids) {
  return Promise.all(ids.map(async (id) => {
    const name = tidy(await load(id));
    return name;
  }));
}
const loadShort = (ids) => {
  return Promise.all(ids.map(async (id) => tidy(await load(id))));
};`;
    const callersIn = async (call: string) => {
      const { steps, calls, callers } = await run(addProbes(code, 'javascript', true), call);
      return steps.flatMap(({ kind, call }) => (kind === 'enter' ? [`${call} ${calls[call]!.name} from ${callers![call]}`] : []));
    };
    expect(await callersIn('loadAll([1, 2])')).toEqual([
      '1 loadAll from 0',
      '2 the inner function from 1',
      '3 load from 2',
      '4 the inner function from 1',
      '5 load from 4',
      '6 tidy from 2',
      '7 tidy from 4',
    ]);
    // A small function has no call of its own, so once it has waited there's no telling who it belongs to
    expect(await callersIn('loadShort([1, 2])')).toEqual([
      '1 loadShort from 0',
      '2 load from 1',
      '3 load from 1',
      '4 tidy from 0',
      '6 tidy from 0',
    ]);
  });
});
