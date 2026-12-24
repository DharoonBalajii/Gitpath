/**
 * Lays a course out as a route.
 *
 * The trunk runs straight. Each module either sits on the trunk (lane 0) or
 * forks off to one side at 45 degrees, carries its lessons as stops, then
 * merges back, exactly like a branch in a git graph.
 */

import type { Point } from './geometry';

export type Lane = -1 | 0 | 1;

export interface RouteModule {
  lane: Lane;
  stops: number;
}

export interface RouteOptions {
  /** Direction the trunk runs: 'x' left to right, 'y' top to bottom */
  axis: 'x' | 'y';
  /** Where the first module may begin */
  start: Point;
  /** Length of trunk or branch given to each stop */
  cell: number;
  /** How far branches sit from the trunk */
  lane: number;
  /** Trunk between one module's merge and the next module's fork */
  gap?: number;
  /** Straight run between a module's fork and its first stop's cell */
  lead?: number;
  /** Leave out modules that would end past this length */
  limit?: number;
}

export interface RouteStop {
  module: number;
  /** Position within its module */
  index: number;
  lane: Lane;
  at: Point;
}

export interface RouteBranch {
  module: number;
  lane: Lane;
  points: Point[];
}

export interface RouteLayout {
  stops: RouteStop[];
  branches: RouteBranch[];
  /** The way a learner travels: out along each branch and back to the trunk */
  journey: Point[];
  /** Position along the axis where the last module ends */
  end: number;
}

export function layoutRoute(modules: readonly RouteModule[], options: RouteOptions): RouteLayout {
  const { axis, start, cell, lane: laneSize, gap = 40, lead = 0, limit = Infinity } = options;
  const [startAlong, trunk] = axis === 'x' ? start : ([start[1], start[0]] as const);

  const place = (along: number, across: number): Point =>
    axis === 'x' ? [along, across] : [across, along];

  const layout: RouteLayout = {
    stops: [],
    branches: [],
    journey: [place(startAlong, trunk)],
    end: startAlong,
  };

  let cursor = startAlong;

  for (let m = 0; m < modules.length; m++) {
    const { lane, stops } = modules[m]!;
    const diagonal = lane === 0 ? 0 : laneSize;
    const length = diagonal * 2 + lead + stops * cell;
    if (cursor + length > limit) break;

    const across = trunk + lane * laneSize;
    const runStart = cursor + diagonal;
    const runEnd = runStart + lead + stops * cell;

    for (let s = 0; s < stops; s++) {
      layout.stops.push({
        module: m,
        index: s,
        lane,
        at: place(runStart + lead + (s + 0.5) * cell, across),
      });
    }

    if (lane !== 0) {
      const points = [
        place(cursor, trunk),
        place(runStart, across),
        place(runEnd, across),
        place(runEnd + diagonal, trunk),
      ];
      layout.branches.push({ module: m, lane, points });
      layout.journey.push(...points);
    }

    layout.end = runEnd + diagonal;
    layout.journey.push(place(layout.end, trunk));
    cursor = layout.end + gap;
  }

  layout.journey = dropRepeats(layout.journey);
  return layout;
}

function dropRepeats(points: Point[]): Point[] {
  return points.filter((p, i) => {
    const before = points[i - 1];
    return !before || before[0] !== p[0] || before[1] !== p[1];
  });
}
