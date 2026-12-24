/** Where the nodes and lines of a concept map go, for a given width in pixels. */

import type { Point } from './geometry';

export interface ConceptNode {
  /** Where the line meets the node's edge */
  at: Point;
  /** Which way the node extends from that point */
  side: 'left' | 'right';
  points: Point[];
}

export interface ConceptLayout {
  height: number;
  centre: Point;
  nodes: ConceptNode[];
}

const ROW = 66;
/** Shortest straight run into a node */
const RUN_IN = 26;

/** Evenly spaced rows around the middle: 3 rows give -66, 0, 66 */
const offsets = (count: number, row: number) =>
  Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * row);

/** The lesson in the middle, with concepts on both sides. */
export function radialLayout(count: number, width: number, nodeWidth: number): ConceptLayout {
  const right = Math.ceil(count / 2);
  const left = count - right;
  const height = Math.max(right * ROW, 200) + 40;
  const cx = width / 2;
  const cy = height / 2;

  const place = (dy: number, side: 'left' | 'right'): ConceptNode => {
    const sign = side === 'right' ? 1 : -1;
    const edge = side === 'right' ? width - nodeWidth : nodeWidth;
    const room = Math.abs(edge - cx) - RUN_IN;
    const diagonal = Math.min(Math.abs(dy), room);
    const y = cy + dy;
    return {
      at: [edge, y],
      side,
      // Straight up or down first when there isn't room to do it all at 45 degrees
      points: tidy([
        [cx, cy],
        [cx, y - Math.sign(dy) * diagonal],
        [cx + sign * diagonal, y],
        [edge, y],
      ]),
    };
  };

  return {
    height,
    centre: [cx, cy],
    nodes: [
      ...offsets(right, ROW).map((dy) => place(dy, 'right')),
      ...offsets(left, ROW).map((dy) => place(dy, 'left')),
    ],
  };
}

/** The lesson on the left. Lines leave side by side, then peel off to each concept. */
export function treeLayout(count: number, width: number, nodeWidth: number, spacing = 10): ConceptLayout {
  const height = Math.max(count * ROW, 200) + 40;
  const cy = height / 2;
  const root = 70;
  const edge = width - nodeWidth;
  const turnEnd = edge - RUN_IN;

  const rows = offsets(count, ROW);
  const tracks = offsets(count, spacing);

  return {
    height,
    centre: [root, cy],
    nodes: rows.map((dy, i) => {
      const from = cy + tracks[i]!;
      const y = cy + dy;
      // Every turn finishes at the same place, so the lines never cross
      const turnStart = Math.max(root + 60, turnEnd - Math.abs(y - from));
      return {
        at: [edge, y],
        side: 'right',
        points: tidy([
          [root, from],
          [turnStart, from],
          [turnEnd, y],
          [edge, y],
        ]),
      };
    }),
  };
}

/** Drops points that sit on top of the one before. */
function tidy(points: Point[]): Point[] {
  return points.filter((p, i) => {
    const before = points[i - 1];
    return !before || Math.hypot(p[0] - before[0], p[1] - before[1]) > 0.01;
  });
}
