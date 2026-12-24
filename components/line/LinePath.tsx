import { roundedPath, type Point } from '@/lib/line/geometry';
import type { LineColor } from '@/lib/line/colors';
import { cn } from '@/lib/utils/cn';

/** One line that draws itself from its first point to its last. */
export function LinePath({
  points,
  line,
  width = 12,
  radius = 28,
  delay = 0,
  time = 1.2,
  linear = false,
  className,
}: {
  points: readonly Point[];
  line: LineColor;
  width?: number;
  radius?: number;
  /** Seconds before it starts drawing */
  delay?: number;
  /** Seconds it takes to draw */
  time?: number;
  /** Steady speed, for lines that have to stay in step with each other */
  linear?: boolean;
  className?: string;
}) {
  return (
    <path
      data-line={line}
      d={roundedPath(points, radius)}
      pathLength={1}
      fill="none"
      strokeWidth={width}
      className={cn('draw stroke-line', className)}
      style={
        {
          '--delay': `${delay}s`,
          '--draw-time': `${time}s`,
          animationTimingFunction: linear ? 'linear' : undefined,
        } as React.CSSProperties
      }
    />
  );
}
