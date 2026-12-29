import { describe, expect, it } from 'vitest';
import { exampleOf } from './bank';
import saved from './bank.json';
import { buildBank, writeEntries } from './build';
import { FAMILIES, PATTERNS } from './catalogue';
import { problemByNumber } from './problems';

describe('the catalogue', () => {
  it('has a family for every pattern, and patterns for every family', () => {
    const families = new Set(FAMILIES.map((f) => f.id));
    expect(new Set(PATTERNS.map((p) => p.family))).toEqual(families);
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
  });

  it.each(PATTERNS.map((p) => [p.id, p] as const))('only suggests problems that exist and are free: %s', (_, pattern) => {
    // Where LeetCode has nothing like it, there has to be something else to do
    if (!pattern.tryIt) expect(pattern.problems.length).toBeGreaterThanOrEqual(2);
    for (const [number] of pattern.problems) expect(problemByNumber(number), `LeetCode ${number}`).toBeDefined();
    // Somebody new to an idea needs somewhere easy to start, if there is one
    const [first] = pattern.problems;
    if (first) expect(problemByNumber(first[0])!.difficulty).not.toBe('Hard');
  });

  it.each(PATTERNS.filter((p) => p.family === 'apps').map((p) => [p.id, p] as const))('shows what goes wrong with a mistake in it: %s', (id, { example }) => {
    const { line, instead, meaning } = example.mistake!;
    expect(example.code.split(line)).toHaveLength(2);
    const question = exampleOf(id).questions.find((q) => q.kind === 'WHAT_IF')!;
    expect(question.question).toContain(`\`${instead ?? line}\``);
    expect(question.explanation).toContain(meaning);
  });

  it('matches bank.json. If this fails, run `pnpm patterns:build`', async () => {
    expect(writeEntries(await buildBank())).toBe(writeEntries(saved));
  });
});
