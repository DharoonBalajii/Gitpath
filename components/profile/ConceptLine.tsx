import { ArrowUpRight } from 'lucide-react';
import { LearnMore } from '@/components/lesson/LearnMore';
import type { LineColor } from '@/lib/line/colors';
import { conceptName } from '@/lib/utils/concepts';
import { cn } from '@/lib/utils/cn';

const STAGES: { label: string; line: LineColor }[] = [
  { label: 'Introduced', line: 'tomato' },
  { label: 'Practiced', line: 'sky' },
  { label: 'Mastered', line: 'green' },
];

/** A concept as a line with three stops. Opens an explanation of the concept. */
export function ConceptLine({ slug, level, delay }: { slug: string; level: number; delay: number }) {
  const reached = Math.min(Math.max(level, 1), STAGES.length);
  const stage = STAGES[reached - 1]!;

  return (
    <LearnMore concept={slug}>
      <button
        type="button"
        data-line={stage.line}
        className="group block w-full rounded-xl px-3 py-3 text-left transition-colors hover:bg-accent"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1 font-display text-lg font-semibold leading-tight">
            <span className="truncate">{conceptName(slug)}</span>
            <ArrowUpRight
              aria-hidden
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </span>
          <span className="shrink-0 text-sm text-muted-foreground">{stage.label}</span>
        </span>

        <span aria-hidden className="relative mt-2.5 flex items-center justify-between">
          <span className="absolute inset-x-2 h-2 bg-track" />
          <span
            className="grow-x absolute inset-x-2 h-2 bg-line"
            style={
              {
                transform: `scaleX(${(reached - 1) / (STAGES.length - 1)})`,
                '--delay': `${delay}s`,
                '--draw-time': '0.7s',
              } as React.CSSProperties
            }
          />
          {STAGES.map((s, i) => (
            <span
              key={s.label}
              className={cn(
                'relative h-5 w-5 animate-pop rounded-full border-4',
                i < reached ? 'border-line bg-line' : 'border-track bg-card',
              )}
              style={{ '--delay': `${delay + i * 0.25}s` } as React.CSSProperties}
            />
          ))}
        </span>
      </button>
    </LearnMore>
  );
}
