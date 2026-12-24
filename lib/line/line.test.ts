import { describe, expect, it } from 'vitest';
import { fractionAlong, roundedPath, type Point, roundedShape } from './geometry';
import { layoutRoute } from './route-layout';

describe('roundedPath', () => {
  it('draws a straight line without curves', () => {
    expect(roundedPath([[0, 0], [100, 0]])).toBe('M0 0L100 0');
  });

  it('rounds the corner between two segments', () => {
    expect(roundedPath([[0, 0], [100, 0], [100, 100]], 20)).toBe('M0 0L80 0Q100 0 100 20L100 100');
  });

  it('tightens the curve when a segment is shorter than the radius', () => {
    expect(roundedPath([[0, 0], [10, 0], [10, 100]], 50)).toBe('M0 0L5 0Q10 0 10 5L10 100');
  });

  it('returns nothing for fewer than two points', () => {
    expect(roundedPath([])).toBe('');
    expect(roundedPath([[5, 5]])).toBe('');
  });
});

describe('fractionAlong', () => {
  const line: Point[] = [[0, 0], [200, 0]];

  it('measures position along a straight line', () => {
    expect(fractionAlong(line, [0, 0])).toBe(0);
    expect(fractionAlong(line, [50, 0])).toBeCloseTo(0.25);
    expect(fractionAlong(line, [200, 0])).toBe(1);
  });

  it('uses the closest point when the target is off the line', () => {
    expect(fractionAlong(line, [100, 40])).toBeCloseTo(0.5);
  });

  it('is symmetrical around a corner', () => {
    expect(fractionAlong([[0, 0], [100, 0], [100, 100]], [100, 0], 20)).toBeCloseTo(0.5);
  });

  it('does not divide by zero on an empty line', () => {
    expect(fractionAlong([[3, 3], [3, 3]], [3, 3])).toBe(0);
  });
});

describe('layoutRoute', () => {
  const options = { axis: 'x' as const, start: [0, 100] as Point, cell: 100, lane: 50, gap: 20 };

  it('keeps lane 0 modules on the trunk', () => {
    const { stops, branches } = layoutRoute([{ lane: 0, stops: 2 }], options);
    expect(branches).toHaveLength(0);
    expect(stops.map((s) => s.at)).toEqual([[50, 100], [150, 100]]);
  });

  it('forks a branch off the trunk and merges it back', () => {
    const { branches, stops, end } = layoutRoute([{ lane: -1, stops: 1 }], options);
    expect(branches[0]!.points).toEqual([[0, 100], [50, 50], [150, 50], [200, 100]]);
    expect(stops[0]!.at).toEqual([100, 50]);
    expect(end).toBe(200);
  });

  it('swaps axes for a vertical route', () => {
    const { branches } = layoutRoute([{ lane: 1, stops: 1 }], {
      ...options,
      axis: 'y',
      start: [100, 0],
    });
    expect(branches[0]!.points).toEqual([[100, 0], [150, 50], [150, 150], [100, 200]]);
  });

  it('leaves room before the first stop when asked', () => {
    const { stops } = layoutRoute([{ lane: 1, stops: 1 }], { ...options, lead: 30 });
    expect(stops[0]!.at).toEqual([130, 150]);
  });

  it('stops adding modules past the limit', () => {
    const modules = [{ lane: 0 as const, stops: 2 }, { lane: 1 as const, stops: 2 }];
    expect(layoutRoute(modules, { ...options, limit: 250 }).stops).toHaveLength(2);
    expect(layoutRoute(modules, { ...options, limit: 1000 }).stops).toHaveLength(4);
  });

  it('visits every stop in order along the journey', () => {
    const { journey, stops } = layoutRoute(
      [{ lane: 0, stops: 1 }, { lane: -1, stops: 2 }, { lane: 1, stops: 2 }],
      options,
    );
    const positions = stops.map((s) => fractionAlong(journey, s.at));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(new Set(positions).size).toBe(positions.length);
  });

  it('handles a course with no modules', () => {
    expect(layoutRoute([], options)).toMatchObject({ stops: [], branches: [], end: 0 });
  });
});

describe('roundedShape', () => {
  it('rounds every corner and closes', () => {
    const path = roundedShape([[0, 0], [40, 0], [40, 40], [0, 40]], 10);
    expect(path).toBe('M0 10Q0 0 10 0L30 0Q40 0 40 10L40 30Q40 40 30 40L10 40Q0 40 0 30Z');
  });

  it('needs at least three points', () => {
    expect(roundedShape([[0, 0], [1, 1]])).toBe('');
  });
});
