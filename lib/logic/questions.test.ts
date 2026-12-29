import { describe, expect, it } from 'vitest';
import { withoutGuards } from './guards';
import bank from './patterns/bank.json';
import type { PatternBank } from './patterns/build';
import { patternById, PATTERNS } from './patterns/catalogue';
import { makeQuestions, spotPattern, type PlacedQuestion } from './questions';
import { makeRunnable } from './run/probe';
import { run } from './run/sandbox';

const entries = Object.entries(bank as unknown as PatternBank);

/** Runs the code as people read it, without probes, and with extra code put in front of or after a line */
async function plain(code: string, call: string, line?: number, before = '', after = '') {
  const lines = code.split('\n');
  if (line) lines[line - 1] = `${before} ${lines[line - 1]!.replace(/\s*\/\/.*$/, '')} ${after}`;
  return (await run(lines.join('\n'), call)).outcome;
}

/** What an option says the code comes to, the way questions word it */
const worded = ({ kind, text }: { kind: string; text: string }) =>
  kind === 'stopped' ? 'It never finishes' : kind === 'error' ? `An error: ${text.replace(/^\w*Error: /, '')}` : text;

describe('questions about the examples', () => {
  const questions = entries.flatMap(([id, { run: code, questions: all }]) =>
    all.map((q) => ({ id: `${id} ${q.kind}`, q, code: code.code, call: code.samples[q.sample]!.call })),
  );
  const ofKind = (kind: PlacedQuestion['kind']) => questions.filter(({ q }) => q.kind === kind).map((x) => [x.id, x] as const);

  it('have one right answer among different options', () => {
    for (const { id, q } of questions) {
      expect(new Set(q.options).size, id).toBe(q.options.length);
      expect(q.options[q.answer], id).toBeDefined();
      expect(q.notes, id).toHaveLength(q.options.length);
      expect(q.options.length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('don’t always have the answer in the same place', () => {
    const places = [0, 1, 2, 3].map((place) => questions.filter(({ q }) => q.answer === place).length);
    for (const count of places) expect(count).toBeGreaterThan(questions.length / 10);
  });

  // The answers are worked out again here in another way, by changing the code itself
  it.each(ofKind('PREDICT_OUTPUT'))('%s', async (_, { q, code, call }) => {
    expect(q.options[q.answer]).toBe(worded(await plain(code, call)));
  });

  it.each(ofKind('LOOP_COUNT'))('%s', async (_, { q, code, call }) => {
    const counted = await plain(`globalThis.count = 0;\n${code}`, `${call};\nglobalThis.count`, q.line! + 1, 'globalThis.count++;');
    expect(q.options[q.answer]).toBe(counted.text);
  });

  it.each(ofKind('TRACE_VALUE'))('%s', async (_, { q, code, call }) => {
    const [, name] = /What is `(.+?)` right after/.exec(q.question)!;
    const time = Number(/for the (\d+)/.exec(q.question)?.[1] ?? 1);
    const kept = await plain(
      `globalThis.kept = [];\n${code}`,
      `${call};\nglobalThis.kept[${time - 1}]`,
      q.line! + 1,
      '',
      `globalThis.kept.push(structuredClone(${name}));`,
    );
    expect(q.options[q.answer]).toBe(kept.text);
  });

  it.each(ofKind('WHAT_IF'))('%s', async (_, { q, code, call }) => {
    const changed = /is changed to `(.+)`\. What does/.exec(q.question)?.[1] ?? '';
    const lines = code.split('\n');
    lines[q.line! - 1] = changed;
    expect(q.options[q.answer]).toBe(worded((await run(lines.join('\n'), call)).outcome));
  });
});

describe('making questions', () => {
  const follow = async (source: string, ...calls: string[]) => {
    const code = makeRunnable(source);
    const samples = [];
    for (const call of calls) samples.push({ call, label: '', trace: await run(code.probed, call) });
    return { ...code, samples };
  };
  const ask = async (source: string, ...calls: string[]) => makeQuestions(await follow(source, ...calls), 5);

  it('works on code nobody prepared', async () => {
    const questions = await ask(
      'export function slugify(title: string): string {\n  const words = title.toLowerCase().split(" ");\n  let slug = "";\n  for (const word of words) {\n    if (!word) continue;\n    slug += (slug ? "-" : "") + word;\n  }\n  return slug;\n}',
      'slugify("Hello  World")',
      'slugify("One")',
    );
    expect(questions.map((q) => q.kind)).toContain('PREDICT_OUTPUT');
    const [predict] = questions;
    expect(predict!.options[predict!.answer]).toBe('"hello-world"');
  });

  it('asks about a mistake that matters before any other', async () => {
    const code = await follow(
      'const notes = [{ owner: "ana", text: "Milk" }, { owner: "bo", text: "Bread" }];\n\nfunction read(id: number, user: string) {\n  const note = notes[id]!;\n  if (note.owner !== user) {\n    return "Not yours";\n  }\n  return note.text;\n}',
      'read(0, "ana")',
      'read(1, "ana")',
    );
    const questions = await makeQuestions(code, 3, { mistakes: await withoutGuards(code) });
    const whatIf = questions.find((q) => q.kind === 'WHAT_IF')!;
    expect(whatIf.question).toBe('Someone deletes lines 5 to 7, the whole `if (note.owner !== user)`. What does `read(1, "ana")` return now?');
    expect(whatIf.options[whatIf.answer]).toBe('"Bread"');
    expect(whatIf.explanation).toBe('With the code as it was, the result is `"Not yours"`. Without those lines, it’s `"Bread"`.');
  });

  it('has nothing to ask about code that gives nothing to compare', async () => {
    expect(await ask('function noop() {}', 'noop()')).toEqual([]);
  });

  it('is the same every time, so a lesson doesn’t change under anyone', async () => {
    const { example } = PATTERNS[0]!;
    const calls = example.samples.map((s) => s.call);
    expect(await ask(example.code, ...calls)).toEqual(await ask(example.code, ...calls));
  });
});

describe('which idea is this?', () => {
  it.each(PATTERNS.map((p) => [p.id, p] as const))('has four to choose from: %s', (_, pattern) => {
    expect(spotPattern(pattern).options).toHaveLength(4);
  });

  it('only offers something else if it’s sure that the code doesn’t do that', () => {
    const { options } = spotPattern(patternById('idempotency'), (other) => other.family !== 'apps' && other.id !== 'debounce');
    expect(options.sort()).toEqual(['Counting', 'Not twice', 'Queue: first in, first out']);
  });
});
