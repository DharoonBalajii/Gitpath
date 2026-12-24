import { describe, expect, it } from 'vitest';
import { flowLines, readFlow } from './flow';

describe('drawing what is passed on as lines', () => {
  it('joins steps that follow on from each other', () => {
    expect(
      flowLines([
        { from: 'Form', to: 'API route', label: 'the address' },
        { from: 'api route', to: 'Database', label: 'a new row' },
      ]),
    ).toEqual([
      [
        { name: 'Form', label: 'the address' },
        { name: 'API route', label: 'a new row' },
        { name: 'Database', label: null },
      ],
    ]);
  });

  it('starts a new line where a step begins somewhere else', () => {
    const lines = flowLines([
      { from: 'A', to: 'B', label: '1' },
      { from: 'C', to: 'D', label: '2' },
    ]);
    expect(lines.map((line) => line.map((stop) => stop.name))).toEqual([['A', 'B'], ['C', 'D']]);
  });

  it('copes with lessons that have none', () => {
    expect(flowLines(readFlow(null))).toEqual([]);
  });
});
