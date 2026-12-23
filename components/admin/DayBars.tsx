'use client';

import { useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils/cn';

interface DayBarsProps {
  title: string;
  /** What's being counted, for one and for many */
  unit: [one: string, many: string];
  /** How to write a value, if that isn't a number of things */
  format?: (value: number) => string;
  /** Counts by UTC day, such as { "2026-12-23": 4 }. Days with nothing can be missing. */
  data: Record<string, number>;
  /** The last day to show, as an ISO date */
  until: string;
  days: number;
}

const DAY = 24 * 60 * 60 * 1000;
// Days are counted in UTC, so they have to be named in UTC too
const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });

/** One bar per day. Point at a bar, or use the arrow keys, to read it. */
export function DayBars({ title, unit, format, data, until, days }: DayBarsProps) {
  const [active, setActive] = useState<number | null>(null);

  const last = new Date(until).getTime();
  const bars = Array.from({ length: days }, (_, i) => {
    const date = new Date(last - (days - 1 - i) * DAY);
    return {
      label: short.format(date),
      weekday: weekday.format(date),
      value: data[date.toISOString().slice(0, 10)] ?? 0,
    };
  });
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);
  const most = Math.max(...bars.map((bar) => bar.value));
  const write = format ?? ((n: number) => n.toLocaleString('en-US'));
  const count = (n: number) => (format ? format(n) : `${write(n)} ${n === 1 ? unit[0] : unit[1]}`);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((now) => Math.min(days - 1, Math.max(0, (now ?? days - 1) + step)));
  };
  const shown = active === null ? undefined : bars[active];

  return (
    <section aria-label={title} className="panel p-6" data-line="sky">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <p className="mt-0.5 text-muted-foreground">
        {total === 0 ? 'Nothing in this period yet.' : `${count(total)}, at most ${write(most)} in a day.`}
      </p>

      {total > 0 && (
        <>
          <div
            role="group"
            tabIndex={0}
            aria-label={`${title}. Use the left and right arrow keys to read each day.`}
            onKeyDown={onKeyDown}
            onFocus={() => setActive((now) => now ?? days - 1)}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            className="relative mt-10 rounded-sm"
          >
            <div className="flex h-28 items-end border-b border-input">
              {bars.map((bar, i) => (
                <div
                  key={bar.label}
                  onPointerEnter={() => setActive(i)}
                  className="flex h-full flex-1 items-end justify-center px-px"
                >
                  <span
                    className={cn(
                      'grow-up w-full max-w-6 rounded-t bg-line transition-opacity',
                      active !== null && active !== i && 'opacity-45',
                    )}
                    style={{ height: `${(bar.value / most) * 100}%`, '--delay': `${i * 0.015}s` } as React.CSSProperties}
                  />
                </div>
              ))}
            </div>
            {/* A week has room to name every bar. Anything longer names its two ends. */}
            <div
              aria-hidden
              className={cn('mt-2 flex text-sm text-muted-foreground', days > 7 && 'justify-between')}
            >
              {days > 7 ? (
                <>
                  <span>{bars[0]?.label}</span>
                  <span>{bars[days - 1]?.label}</span>
                </>
              ) : (
                bars.map((bar) => (
                  <span key={bar.label} className="flex-1 text-center">
                    {bar.weekday}
                  </span>
                ))
              )}
            </div>

            <p
              aria-live="polite"
              className={cn(
                'pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1 text-sm text-background transition-opacity',
                !shown && 'opacity-0',
              )}
              style={{
                left: `${(((active ?? 0) + 0.5) / days) * 100}%`,
                // Leans inwards near the edges, so it never leaves the panel
                transform: `translateX(-${(((active ?? 0) + 0.5) / days) * 100}%)`,
              }}
            >
              {shown && (
                <>
                  <strong className="font-semibold">{count(shown.value)}</strong> on {shown.label}
                </>
              )}
            </p>
          </div>

          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
            <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border-2 border-border">
              <table className="w-full tabular-nums">
                <thead className="sticky top-0 bg-muted text-left">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Day (UTC)</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold first-letter:uppercase">{unit[1]}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {bars.map((bar) => (
                    <tr key={bar.label}>
                      <td className="px-3 py-1.5">{bar.label}</td>
                      <td className="px-3 py-1.5 text-right">{write(bar.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
