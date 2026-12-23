'use client';

import { motion } from 'framer-motion';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { fractionAlong, roundedPath, type Point } from '@/lib/line/geometry';
import { layoutRoute, type RouteLayout } from '@/lib/line/route-layout';
import { LinePath } from '@/components/line/LinePath';
import { cn } from '@/lib/utils/cn';
import type { SampleModule, SampleRoute } from './sample-routes';

const RADIUS = 28;
/** Pixels of line drawn per second. Shared, so branches keep pace with the trunk. */
const SPEED = 1150;
/** Trunk position, lined up with the trunk in the logo above it */
export const TRUNK_X = 8;

interface MapGeometry extends RouteLayout {
  trunk: Point[];
  width: number;
  height: number;
}

export function horizontalGeometry(modules: readonly SampleModule[]): MapGeometry {
  const y = 176;
  const layout = layoutRoute(toSpec(modules), {
    axis: 'x',
    start: [70, y],
    cell: 122,
    lane: 96,
    gap: 26,
  });
  const width = layout.end + 1200;
  return { ...layout, trunk: [[TRUNK_X, -2], [TRUNK_X, y], [width, y]], width, height: 348 };
}

export function verticalGeometry(modules: readonly SampleModule[]): MapGeometry {
  const layout = layoutRoute(
    toSpec(modules).map((m) => ({ ...m, lane: m.lane === 0 ? (0 as const) : (1 as const) })),
    { axis: 'y', start: [TRUNK_X, 0], cell: 82, lane: 44, gap: 14 },
  );
  const height = layout.end + 56;
  return { ...layout, trunk: [[TRUNK_X, -2], [TRUNK_X, height]], width: 80, height };
}

const toSpec = (modules: readonly SampleModule[]) =>
  modules.map((m) => ({ lane: m.lane, stops: m.lessons.length }));

/** Seconds until a trunk travelling at SPEED reaches this point. */
function arrival(geometry: MapGeometry, axis: 'x' | 'y', at: Point, start: number) {
  const corner = axis === 'x' ? geometry.trunk[1]![1] : 0;
  const along = axis === 'x' ? at[0] - TRUNK_X : at[1];
  return start + (corner + along) / SPEED;
}

/**
 * A course drawn as a line map. The trunk enters from above at the logo's
 * position, so it reads as one line running down the page.
 */
export function RouteMap({
  route,
  geometry,
  axis,
  active,
  onHover,
  drawDelay,
  className,
}: {
  route: SampleRoute;
  geometry: MapGeometry;
  axis: 'x' | 'y';
  /** Index into geometry.stops of the stop the marker is at */
  active: number;
  onHover: (stop: number | null) => void;
  drawDelay: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const { stops, branches, trunk, journey, width, height } = geometry;
  const current = stops[active] ?? stops[0];
  if (!current) return null;

  const trunkLength = (axis === 'x' ? trunk[1]![1] + width : height) / SPEED;
  const markerDelay = arrival(geometry, axis, stops[0]!.at, drawDelay) + 0.5;
  // Labels sit outside the branch, so the pill goes on the trunk side of it
  const pillAbove = current.lane !== -1;

  return (
    <div className={cn('relative', className)} style={{ width, height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-0 overflow-visible"
        aria-hidden
      >
        {branches.map((branch) => {
          const first = branch.points[0]!;
          const last = branch.points[branch.points.length - 1]!;
          const run = axis === 'x' ? last[0] - first[0] : last[1] - first[1];
          return (
            <LinePath
              key={branch.module}
              points={branch.points}
              line={route.modules[branch.module]!.line}
              radius={RADIUS}
              delay={arrival(geometry, axis, first, drawDelay)}
              time={run / SPEED + 0.12}
              linear
            />
          );
        })}
        <LinePath points={trunk} line="yellow" radius={44} delay={drawDelay} time={trunkLength} linear />
      </svg>

      {axis === 'x' &&
        branches.map((branch) => {
          const [, from, to] = branch.points;
          const { name, line } = route.modules[branch.module]!;
          return (
            <p
              key={branch.module}
              data-line={line}
              className="absolute w-60 animate-fade-in text-center font-display text-[0.9375rem] font-semibold text-line"
              style={{
                left: (from![0] + to![0]) / 2 - 120,
                top: from![1] + (branch.lane === -1 ? 52 : -74),
                animationDelay: `${arrival(geometry, axis, from!, drawDelay) + 0.3}s`,
              }}
            >
              {name}
            </p>
          );
        })}

      <ol className="absolute inset-0">
        {stops.map((stop, i) => {
          const lesson = route.modules[stop.module]!.lessons[stop.index]!;
          const delay = arrival(geometry, axis, stop.at, drawDelay);
          return (
            <li
              key={i}
              className="absolute"
              style={{ left: stop.at[0], top: stop.at[1], '--delay': `${delay}s` } as React.CSSProperties}
              onMouseEnter={() => onHover(i)}
              onMouseLeave={() => onHover(null)}
            >
              <span className="absolute -left-2.5 -top-2.5 h-5 w-5">
                <span className="stop-dot block h-full w-full animate-pop" />
              </span>
              {/* Position on the outer span, animation on the inner one: both use transform */}
              <span
                className={cn(
                  'absolute',
                  axis === 'x' && 'flex h-16 w-28 -translate-x-1/2 justify-center text-center',
                  axis === 'x' && (stop.lane === -1 ? '-top-[86px] items-end' : 'top-[22px] items-start'),
                  axis === 'y' && 'left-6 top-0 w-[calc(100vw-8.5rem)] max-w-sm -translate-y-1/2',
                )}
              >
                <span
                  className={cn(
                    'block animate-rise font-display font-medium leading-[1.15] transition-colors duration-300',
                    axis === 'x' ? 'text-[0.9375rem]' : 'text-base',
                    i === active ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {lesson.title}
                  {axis === 'x' ? (
                    <span className="sr-only">, from {lesson.file}</span>
                  ) : (
                    <span className="mt-1 block font-mono text-xs text-muted-foreground">
                      {lesson.file}
                    </span>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {/* The learner's marker. It rides the journey path, so it takes every fork and merge. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 z-10 h-0 w-0"
        style={{ offsetPath: `path("${roundedPath(journey, RADIUS)}")`, offsetRotate: '0deg' }}
        initial={false}
        animate={{ offsetDistance: `${fractionAlong(journey, current.at, RADIUS) * 100}%` }}
        transition={{
          duration: reduceMotion ? 0 : 0.95,
          ease: motionTokens.easing.inOut,
        }}
      >
        <span
          className="absolute -left-4 -top-4 grid h-8 w-8 animate-pop place-items-center"
          style={{ '--delay': `${markerDelay}s` } as React.CSSProperties}
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-primary" />
          <span className="relative h-8 w-8 rounded-full border-[5px] border-[hsl(var(--stop-ring))] bg-primary shadow-[0_0_0_3px_hsl(var(--primary))]" />
        </span>
        {axis === 'x' && (
          <motion.span
            className="absolute left-0 top-0"
            initial={false}
            animate={{ y: pillAbove ? -56 : 26 }}
            transition={springs.gentle}
          >
            <span className="block w-max -translate-x-1/2">
              <span
                className="block animate-pop rounded-full bg-primary px-2.5 py-1.5 font-display text-[0.8125rem] font-bold leading-none text-primary-foreground"
                style={{ '--delay': `${markerDelay + 0.2}s` } as React.CSSProperties}
              >
                You are here
              </span>
            </span>
          </motion.span>
        )}
      </motion.div>
    </div>
  );
}
