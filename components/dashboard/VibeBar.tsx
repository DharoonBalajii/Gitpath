import { normaliseVibe } from '@/lib/utils/xp';
import { cn } from '@/lib/utils/cn';

interface VibeBarProps {
  rawVibe: number;
}

const STAGES = [
  { from: 0, name: 'Getting started' },
  { from: 25, name: 'Warming up' },
  { from: 50, name: 'Grooving' },
  { from: 80, name: 'On fire' },
];

/** The vibe score as a short line with a stop for each stage. */
export function VibeBar({ rawVibe }: VibeBarProps) {
  const pct = normaliseVibe(rawVibe);
  const stage = STAGES.findLastIndex((s) => pct >= s.from);

  return (
    <div data-line="orchid" className="border-t-2 border-border pt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-lg font-bold">Vibe: {STAGES[stage]!.name.toLowerCase()}</h3>
        <span className="text-sm text-muted-foreground">{rawVibe.toLocaleString('en-US')} pts</span>
      </div>
      <div aria-hidden className="relative mt-4 h-5">
        <span className="absolute inset-x-0 top-1.5 h-2 rounded-full bg-track" />
        <span
          className="grow-x absolute inset-x-0 top-1.5 h-2 rounded-full bg-line"
          style={{ transform: `scaleX(${pct / 100})`, '--delay': '0.6s' } as React.CSSProperties}
        />
        {STAGES.map((s, i) => (
          <span key={s.name} className="absolute top-0 h-5 w-5" style={{ left: `calc(${s.from}% - ${s.from / 100} * 1.25rem)` }}>
            <span
              className={cn(
                'block h-full w-full animate-pop rounded-full border-[5px]',
                i <= stage ? 'border-line bg-line' : 'border-track bg-card',
              )}
              style={{ '--delay': `${0.7 + i * 0.12}s` } as React.CSSProperties}
            />
          </span>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Goes up every time you answer a quiz or finish a lesson.
      </p>
    </div>
  );
}
