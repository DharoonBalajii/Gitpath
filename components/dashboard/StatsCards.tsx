import { CountUp } from '@/components/motion/CountUp';
import { xpProgressInLevel } from '@/lib/utils/xp';

interface StatsCardsProps {
  xp: number;
  level: number;
  /** Up to three numbers for the bottom row */
  totals: { value: number; label: string }[];
}

/** XP, level and totals. Level progress is a line from this level to the next. */
export function StatsCards({ xp, level, totals }: StatsCardsProps) {
  const { current, needed, pct } = xpProgressInLevel(xp, level);

  return (
    <div>
      <p className="font-display text-5xl font-extrabold leading-none tracking-tight">
        <CountUp value={xp} />
        <span className="ml-2 text-2xl font-bold text-muted-foreground">XP</span>
      </p>

      <div className="mt-6 flex items-center" aria-hidden data-line="yellow">
        <span className="relative z-10 grid h-11 min-w-11 place-items-center rounded-full bg-line px-2 font-display text-lg font-extrabold text-line-foreground">
          {level}
        </span>
        <span className="relative -mx-1 h-3 flex-1 bg-track">
          <span
            className="grow-x absolute inset-0 bg-line"
            style={{ transform: `scaleX(${pct / 100})`, '--delay': '0.35s' } as React.CSSProperties}
          />
        </span>
        <span className="relative z-10 grid h-9 min-w-9 place-items-center rounded-full border-[5px] border-track bg-card px-1 font-display text-sm font-bold text-muted-foreground">
          {level + 1}
        </span>
      </div>
      <p className="mt-3 text-muted-foreground">
        Level {level}. {(needed - current).toLocaleString('en-US')} XP to level {level + 1}.
      </p>

      <dl className="mt-6 grid grid-cols-3 gap-2 border-t-2 border-border pt-5">
        {totals.map((item) => (
          <div key={item.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-tight text-muted-foreground">{item.label}</dt>
            <dd className="font-display text-2xl font-bold">
              <CountUp value={item.value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
