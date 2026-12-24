import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../patterns/catalogue';
import { makeRunnable } from './probe';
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
      expect((await run(probed, call)).outcome).toEqual((await run(example.code, call)).outcome);
    }
  });
});
