/**
 * Geometry for Gitpath's lines: straight runs joined by rounded corners, the
 * way both transit maps and git graphs are drawn.
 *
 * Everything here is pure, so the same numbers come out on the server and in
 * the browser.
 */

export type Point = readonly [x: number, y: number];

const round = (n: number) => Math.round(n * 100) / 100;

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function moveTowards(from: Point, to: Point, by: number): Point {
  const length = distance(from, to);
  if (length === 0) return from;
  const t = by / length;
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}

interface Corner {
  enter: Point;
  at: Point;
  exit: Point;
}

/** The rounded corner at each inner point. Short segments get a tighter curve. */
function cornersOf(points: readonly Point[], radius: number): Corner[] {
  const corners: Corner[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1]!;
    const at = points[i]!;
    const after = points[i + 1]!;
    const r = Math.min(radius, distance(before, at) / 2, distance(at, after) / 2);
    corners.push({ enter: moveTowards(at, before, r), at, exit: moveTowards(at, after, r) });
  }
  return corners;
}

const fmt = (p: Point) => `${round(p[0])} ${round(p[1])}`;

/** SVG path data for a line through `points`, with rounded corners. */
export function roundedPath(points: readonly Point[], radius = 24): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return '';

  const middle = cornersOf(points, radius)
    .map((c) => `L${fmt(c.enter)}Q${fmt(c.at)} ${fmt(c.exit)}`)
    .join('');
  return `M${fmt(first)}${middle}L${fmt(last)}`;
}

/** SVG path data for a closed shape through `points`, with rounded corners. */
export function roundedShape(points: readonly Point[], radius = 12): string {
  if (points.length < 3) return '';
  // Walk one point past each end so the first and last corners get rounded too
  const loop = [points[points.length - 1]!, ...points, points[0]!];
  const corners = cornersOf(loop, radius).map((c) => `L${fmt(c.enter)}Q${fmt(c.at)} ${fmt(c.exit)}`);
  return `M${corners.join('').slice(1)}Z`;
}

const CURVE_STEPS = 12;

/** Points along the rounded line, dense enough to measure it. */
function sample(points: readonly Point[], radius: number): Point[] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [];

  const out: Point[] = [first];
  for (const { enter, at, exit } of cornersOf(points, radius)) {
    for (let step = 0; step <= CURVE_STEPS; step++) {
      const t = step / CURVE_STEPS;
      const u = 1 - t;
      out.push([
        u * u * enter[0] + 2 * u * t * at[0] + t * t * exit[0],
        u * u * enter[1] + 2 * u * t * at[1] + t * t * exit[1],
      ]);
    }
  }
  out.push(last);
  return out;
}

/**
 * How far along the line `target` sits, from 0 (start) to 1 (end).
 * Uses the closest point on the line, so `target` doesn't have to be exact.
 */
export function fractionAlong(points: readonly Point[], target: Point, radius = 24): number {
  const samples = sample(points, radius);
  let total = 0;
  let bestDistance = Infinity;
  let bestLength = 0;

  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    const length = distance(a, b);
    if (length === 0) continue;

    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const along = ((target[0] - a[0]) * dx + (target[1] - a[1]) * dy) / (length * length);
    const t = Math.min(1, Math.max(0, along));
    const d = distance(target, [a[0] + dx * t, a[1] + dy * t]);
    if (d < bestDistance) {
      bestDistance = d;
      bestLength = total + length * t;
    }
    total += length;
  }

  return total === 0 ? 0 : bestLength / total;
}
