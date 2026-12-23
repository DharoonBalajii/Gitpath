import { cn } from '@/lib/utils/cn';

/** A numbered stop for each step, joined by a line that is lit as far as the current one. */
export function StepStops({
  count, current, onPick, className,
}: {
  count: number;
  current: number;
  onPick: (step: number) => void;
  className?: string;
}) {
  return (
    <ol className={cn('flex items-center', className)}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={cn('flex items-center', i > 0 && 'min-w-0 flex-1')}>
          {i > 0 && (
            <span aria-hidden className={cn('h-2 min-w-2 flex-1 transition-colors duration-300', i <= current ? 'bg-line' : 'bg-track')} />
          )}
          <button
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Step ${i + 1}`}
            aria-current={i === current ? 'step' : undefined}
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-full border-4 font-display text-sm font-bold transition-colors duration-300',
              i <= current ? 'border-line bg-line text-line-foreground' : 'border-track text-muted-foreground hover:border-line',
            )}
          >
            {i + 1}
          </button>
        </li>
      ))}
    </ol>
  );
}
