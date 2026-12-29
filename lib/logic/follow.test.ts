import { describe, expect, it } from 'vitest';
import { describeEnd, describeStep, framesAt } from './follow';
import { exampleOf } from './patterns/bank';
import { PATTERNS, type PatternId } from './patterns/catalogue';

const traceOf = (id: PatternId, sample = 0) => exampleOf(id).run.samples[sample]!.trace;
const say = (id: PatternId) => traceOf(id).steps.map((step) => describeStep(traceOf(id), step));

describe('what happened, in words', () => {
  it('follows a loop', () => {
    expect(say('counting')).toEqual([
      '`countVotes` starts, with `votes` set to `["tea", "cake", "tea"]`.',
      '`counts` is now `{}`.',
      'The next one: `name` is `"tea"`.',
      '`counts` is now `{ tea: 1 }`.',
      'The next one: `name` is `"cake"`.',
      '`counts` is now `{ tea: 1, cake: 1 }`.',
      'The next one: `name` is `"tea"`.',
      '`counts` is now `{ tea: 2, cake: 1 }`.',
      '`countVotes` gives back `{ tea: 2, cake: 1 }`.',
    ]);
  });

  it('starts with what a function is given, and not with what was there before', () => {
    const trace = traceOf('idempotency');
    expect(describeStep(trace, trace.steps[0]!)).toBe('`checkout` starts, with `requestId` set to `"r1"` and `amount` set to `30`.');
  });

  it('only says that an error stops a function if it does', () => {
    const errorIn = (id: PatternId, sample: number) => {
      const trace = traceOf(id, sample);
      return describeStep(trace, trace.steps.find((s) => s.kind === 'throw')!);
    };
    expect(errorIn('retry', 1)).toBe('`retry` stops with an error: `Error: no luck on try 2`.');
    expect(errorIn('error-handling', 2)).toBe('`save` runs into an error: `Error: the server said 500`.');
  });

  it('says what a call of several lines came to, and doesn’t say anything twice', () => {
    expect(describeEnd(traceOf('counting'))).toBeNull();
    expect(describeEnd(traceOf('transaction', 1))).toBe('At the end, the call above comes to `{ ana: 50, bo: 20 }`.');
    expect(describeEnd(traceOf('idempotency'))).toBe('At the end, the call above comes to `30`.');
  });

  it('says something about every step of every example', () => {
    for (const { id } of PATTERNS) {
      for (const { trace } of exampleOf(id).run.samples) {
        for (const step of trace.steps) {
          const text = describeStep(trace, step);
          expect(text).toMatch(/^[A-Z`\d][\s\S]*\.$/);
          expect(text).not.toMatch(/undefined set|``|NaN mill/);
          // Every piece of code is closed again
          expect(text.split('`').length % 2).toBe(1);
        }
      }
    }
  });
});

describe('what is in the variables', () => {
  it('collects them as they come, and marks the ones that just changed', () => {
    expect(framesAt(traceOf('counting'), 3)).toEqual([
      {
        name: 'countVotes',
        vars: [
          { name: 'votes', value: '["tea", "cake", "tea"]', isNew: false },
          { name: 'counts', value: '{ tea: 1 }', isNew: true },
          { name: 'name', value: '"tea"', isNew: false },
        ],
      },
    ]);
  });

  it('keeps the variables of each call to the same function apart', () => {
    const trace = traceOf('recursion');
    const inside = trace.steps.findIndex((s) => s.call === 2 && s.vars?.flat === '[2]');
    const [outer, inner] = framesAt(trace, inside);
    expect(outer!.vars).toContainEqual({ name: 'flat', value: '[1]', isNew: false });
    expect(inner!.vars).toContainEqual({ name: 'flat', value: '[2]', isNew: true });
  });

  it('shows what was running while time goes by', () => {
    const trace = traceOf('async-steps');
    const time = trace.steps.findIndex((s) => s.kind === 'time');
    expect(framesAt(trace, time).length).toBeGreaterThan(0);
    expect(framesAt(trace, 9999)).toEqual([]);
  });
});
