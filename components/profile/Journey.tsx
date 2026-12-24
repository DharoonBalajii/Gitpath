import Link from 'next/link';
import type { LineColor } from '@/lib/line/colors';
import { cn } from '@/lib/utils/cn';

export interface JourneyStop {
  id: string;
  title: string;
  href: string;
  course: string;
  module: string;
  line: LineColor;
  xp: number;
  date: string;
}

/** Seconds between one stop appearing and the next */
const STEP = 0.07;

/** Finished lessons back to the day you joined, latest first, in their modules' colours. */
export function Journey({ stops, earlier, joined }: { stops: JourneyStop[]; earlier: number; joined: string }) {
  const delay = (row: number) => ({ '--delay': `${0.15 + row * STEP}s`, '--draw-time': '0.35s' }) as React.CSSProperties;

  return (
    <ol>
      {stops.map((stop, i) => (
        <li key={stop.id} data-line={stop.line} className="group relative grid grid-cols-[1.5rem_1fr] gap-x-4 lg:grid-cols-[5rem_1fr] lg:gap-x-6">
          <Track delay={delay(i)} />
          <Stop delay={delay(i)} />
          <Link href={stop.href} className="-mx-3 flex items-start justify-between gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-accent">
            <span className="min-w-0">
              <span className="block font-display text-lg font-semibold leading-snug">{stop.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                <span className="font-semibold text-line">{stop.module}</span>
                <span className="max-sm:hidden">, {stop.course}</span>
              </span>
            </span>
            <span className="shrink-0 pt-0.5 text-right">
              <span className="block font-display font-bold">+{stop.xp} XP</span>
              <span className="block text-sm text-muted-foreground">{stop.date}</span>
            </span>
          </Link>
        </li>
      ))}

      {earlier > 0 && (
        <li data-line="yellow" className="relative grid grid-cols-[1.5rem_1fr] gap-x-4 lg:grid-cols-[5rem_1fr] lg:gap-x-6">
          <span
            aria-hidden
            className="absolute inset-y-0 left-[7px] w-2.5 bg-[repeating-linear-gradient(to_bottom,hsl(var(--line))_0_8px,transparent_8px_16px)] lg:left-[35px]"
          />
          <p className="col-start-2 py-3.5 text-muted-foreground">
            and {earlier} earlier {earlier === 1 ? 'lesson' : 'lessons'}
          </p>
        </li>
      )}

      <li data-line="yellow" className="relative grid grid-cols-[1.5rem_1fr] gap-x-4 lg:grid-cols-[5rem_1fr] lg:gap-x-6">
        <Track end delay={delay(stops.length)} />
        <Stop delay={delay(stops.length)} />
        <p className="py-3">
          <span className="block font-display text-lg font-semibold leading-snug">Joined Gitpath</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{joined}</span>
        </p>
      </li>
    </ol>
  );
}

function Track({ end, delay }: { end?: boolean; delay: React.CSSProperties }) {
  return (
    <span
      aria-hidden
      className={cn('grow-y absolute left-[7px] top-0 w-2.5 bg-line lg:left-[35px]', end ? 'h-7' : 'h-full')}
      style={delay}
    />
  );
}

function Stop({ delay }: { delay: React.CSSProperties }) {
  return (
    <span
      aria-hidden
      className="relative mt-4 h-6 w-6 animate-pop justify-self-center rounded-full border-[5px] border-line bg-[hsl(var(--stop))]"
      style={delay}
    />
  );
}
