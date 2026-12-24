import { Check } from 'lucide-react';
import type { Level } from '@/lib/learning/types';
import { cn } from '@/lib/utils/cn';

/** How well someone knows an idea, as a stop that fills up. Say the level in words next to it. */
export function LevelStop({ level, className }: { level: Level; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-6 w-6 shrink-0 place-items-center rounded-full border-[5px] bg-card',
        level === 0 ? 'border-track' : 'border-line',
        level === 3 && 'bg-line text-line-foreground',
        className,
      )}
    >
      {level === 2 && <span className="h-2 w-2 rounded-full bg-line" />}
      {level === 3 && <Check className="h-4 w-4" strokeWidth={4.5} />}
    </span>
  );
}
