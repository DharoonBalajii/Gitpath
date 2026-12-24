import { moduleLine } from '@/lib/line/colors';
import { cn } from '@/lib/utils/cn';

interface StripModule {
  id: string;
  lessons: readonly { id: string; done: boolean }[];
}

/**
 * A whole course in one row: a stop for each lesson in its module's colour,
 * filled in as far as you've got. Decorative, so say the numbers in text too.
 */
export function CourseStrip({
  modules,
  nextId,
  size = 'sm',
  className,
}: {
  modules: readonly StripModule[];
  /** The lesson to put the marker on */
  nextId?: string;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const stops = modules.flatMap((module, m) =>
    module.lessons.map((lesson) => ({ ...lesson, line: moduleLine(m) })),
  );
  const large = size === 'lg';
  // Long courses get smaller stops so they stay separate
  const crowded = stops.length > (large ? 26 : 18);
  const dot = large ? (crowded ? 'h-3 w-3' : 'h-5 w-5') : crowded ? 'h-1.5 w-1.5' : 'h-3 w-3';
  const bar = large ? 'h-2.5' : 'h-1.5';
  const nextIndex = stops.findIndex((s) => s.id === nextId);

  return (
    <div aria-hidden className={cn('relative flex items-center', large ? 'h-10' : 'h-5', className)}>
      {stops.map((stop, i) => {
        const isNext = i === nextIndex;
        const ends = cn(i === 0 && 'left-1/2', i === stops.length - 1 && 'right-1/2');
        return (
          <span
            key={stop.id}
            data-line={stop.line}
            className="relative flex h-full min-w-0 flex-1 items-center justify-center"
          >
            <span className={cn('absolute inset-x-0', bar, ends, 'bg-track')} />
            {stop.done && (
              <span
                className={cn('grow-x absolute inset-x-0', bar, ends, 'bg-line')}
                style={{ '--delay': `${0.15 + i * 0.06}s`, '--draw-time': '0.25s' } as React.CSSProperties}
              />
            )}
            {isNext ? (
              <span data-line="yellow" className={cn('relative z-10 shrink-0', large ? 'h-8 w-8' : 'h-4 w-4')}>
                <span className="absolute inset-0 animate-ping rounded-full bg-line" />
                <span
                  className={cn(
                    'absolute inset-0 rounded-full border-[hsl(var(--stop-ring))] bg-line shadow-[0_0_0_2px_hsl(var(--line))]',
                    large ? 'border-[5px]' : 'border-2',
                  )}
                />
              </span>
            ) : (
              <span
                className={cn(
                  'relative rounded-full',
                  dot,
                  stop.done
                    ? 'bg-[hsl(var(--stop))] shadow-[0_0_0_2px_hsl(var(--stop-ring))]'
                    : 'bg-card shadow-[inset_0_0_0_3px_hsl(var(--track))]',
                )}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}
