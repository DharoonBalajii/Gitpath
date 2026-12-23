'use client';

import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';

const STEPS = ['Fetching files', 'Analyzing code', 'Writing lessons'];

/** A course being built, as a line with three stops. `step` 3 means it's finished. */
export function ImportSteps({ step, className }: { step: number; className?: string }) {
  return (
    <div className={className}>
      <ol className="relative grid grid-cols-3" data-line="green">
        <span aria-hidden className="absolute left-[16.67%] right-[16.67%] top-[11px] h-2 bg-track">
          <motion.span
            className="absolute inset-0 origin-left bg-line"
            initial={false}
            animate={{ scaleX: Math.min(1, step / (STEPS.length - 1)) }}
            transition={{ duration: 0.8, ease: motionTokens.easing.inOut }}
          />
        </span>
        {STEPS.map((name, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li
              key={name}
              aria-current={active ? 'step' : undefined}
              className="flex flex-col items-center gap-2 text-center"
            >
              <span className="relative grid h-[30px] w-[30px] place-items-center">
                {active && <span className="absolute inset-0 animate-ping rounded-full bg-line" />}
                <span
                  className={cn(
                    'relative grid h-full w-full place-items-center rounded-full border-[5px] transition-colors duration-500',
                    done ? 'border-line bg-line text-line-foreground' : 'bg-card',
                    active && 'border-line',
                    !done && !active && 'border-track',
                  )}
                >
                  {done && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={springs.bouncy}>
                      <Check className="h-4 w-4" strokeWidth={4} />
                    </motion.span>
                  )}
                </span>
              </span>
              <span
                className={cn(
                  'font-display text-[0.8125rem] font-semibold leading-tight',
                  active || done ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {name}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Which step the text from useRepositoryImport belongs to. */
export function importStep(progress: string): number {
  if (progress.includes('ready')) return 3;
  if (progress.includes('road map')) return 2;
  if (progress.includes('Analyzing')) return 1;
  return 0;
}
