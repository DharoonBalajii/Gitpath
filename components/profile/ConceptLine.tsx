import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { LearnMore } from '@/components/lesson/LearnMore';
import { LEVEL_LINES, LEVEL_NAMES } from '@/lib/learning/levels';
import type { Level } from '@/lib/learning/types';
import { isPatternId, patternById } from '@/lib/logic/patterns/catalogue';
import { noteOn } from '@/lib/utils/concept-notes';
import { conceptName } from '@/lib/utils/concepts';
import { cn } from '@/lib/utils/cn';

const STOPS = [1, 2, 3] as const;

/** A concept as a line with three stops. Opens what there is to read about it, if there is anything. */
export function ConceptLine({ slug, level, delay }: { slug: string; level: number; delay: number }) {
  const reached = Math.min(Math.max(level, 1), STOPS.length) as Exclude<Level, 0>;
  const idea = isPatternId(slug) ? patternById(slug) : null;
  const opens = idea !== null || noteOn(slug) !== null;

  const box = 'group block w-full rounded-xl px-3 py-3 text-left';
  const line = LEVEL_LINES[reached];
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1 font-display text-lg font-semibold leading-tight">
          <span className="truncate">{idea?.name ?? conceptName(slug)}</span>
          {opens && (
            <ArrowUpRight
              aria-hidden
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          )}
        </span>
        <span className="shrink-0 text-sm text-muted-foreground">{LEVEL_NAMES[reached]}</span>
      </span>

      <span aria-hidden className="relative mt-2.5 flex items-center justify-between">
        <span className="absolute inset-x-2 h-2 bg-track" />
        <span
          className="grow-x absolute inset-x-2 h-2 bg-line"
          style={
            {
              transform: `scaleX(${(reached - 1) / (STOPS.length - 1)})`,
              '--delay': `${delay}s`,
              '--draw-time': '0.7s',
            } as React.CSSProperties
          }
        />
        {STOPS.map((stop, i) => (
          <span
            key={stop}
            className={cn(
              'relative h-5 w-5 animate-pop rounded-full border-4',
              stop <= reached ? 'border-line bg-line' : 'border-track bg-card',
            )}
            style={{ '--delay': `${delay + i * 0.25}s` } as React.CSSProperties}
          />
        ))}
      </span>
    </>
  );

  if (idea) {
    return (
      <Link href={`/logic/${idea.id}`} data-line={line} className={cn(box, 'transition-colors hover:bg-accent')}>
        {body}
      </Link>
    );
  }
  if (!opens) {
    return (
      <div data-line={line} className={box}>
        {body}
      </div>
    );
  }
  return (
    <LearnMore concept={slug}>
      <button type="button" data-line={line} className={cn(box, 'transition-colors hover:bg-accent')}>
        {body}
      </button>
    </LearnMore>
  );
}
