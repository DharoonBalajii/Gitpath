'use client';

import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { Burst } from '@/components/motion/Burst';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';

export type OptionState =
  /** Can be picked */
  | 'idle'
  | 'selected'
  /** After checking: the right answer, the wrong one that was picked, and the rest */
  | 'correct'
  | 'wrong'
  | 'dimmed';

const LINE_FOR: Partial<Record<OptionState, string>> = {
  selected: 'sky',
  correct: 'green',
  wrong: 'tomato',
};

/** One quiz answer. Shows its number key, then a tick or cross once checked. */
export function QuizOption({
  number,
  state,
  celebrate = false,
  onSelect,
  children,
}: {
  number: number;
  state: OptionState;
  /** Throw a burst, for when the learner picked this one and it was right */
  celebrate?: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  const checked = state === 'correct' || state === 'wrong' || state === 'dimmed';

  return (
    <motion.button
      type="button"
      disabled={checked}
      aria-pressed={state === 'selected'}
      onClick={onSelect}
      data-line={LINE_FOR[state]}
      animate={state === 'wrong' ? { x: [0, -8, 7, -5, 3, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      className={cn(
        'relative flex w-full items-center gap-3.5 rounded-2xl border-2 p-3 pr-4 text-left leading-snug transition-[background-color,border-color,box-shadow,opacity] duration-200',
        state === 'idle' &&
          'border-border bg-card shadow-[0_3px_0_0_hsl(var(--border))] hover:border-input hover:bg-accent active:shadow-none',
        (state === 'selected' || state === 'correct' || state === 'wrong') &&
          'border-line bg-line/15 shadow-[0_3px_0_0_hsl(var(--line))]',
        state === 'dimmed' && 'border-border bg-card opacity-55',
      )}
    >
      <span
        className={cn(
          'relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 font-mono text-sm font-semibold transition-colors',
          state === 'idle' || state === 'dimmed'
            ? 'border-border text-muted-foreground'
            : 'border-line bg-line text-line-foreground',
        )}
      >
        {state === 'correct' || state === 'wrong' ? (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={springs.bouncy}>
            {state === 'correct' ? (
              <Check className="h-5 w-5" strokeWidth={3.5} />
            ) : (
              <X className="h-5 w-5" strokeWidth={3.5} />
            )}
          </motion.span>
        ) : (
          number
        )}
        {state === 'correct' && celebrate && <Burst />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {state === 'correct' && <span className="sr-only">Correct answer</span>}
      {state === 'wrong' && <span className="sr-only">Your answer, incorrect</span>}
    </motion.button>
  );
}
