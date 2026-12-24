'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';

export interface PageSection {
  id: string;
  label: string;
}

interface ContentsLineProps {
  sections: readonly PageSection[];
  /** What a screen reader calls this list */
  label: string;
  /** Height of one row. The line is measured from it. */
  row?: number;
  /** How far the line reaches up, to join something above. 0 starts it at the first stop. */
  lead?: number;
  /** A section counts as reached once its top is this far down the window */
  mark?: number;
  className?: string;
}

/** A page's sections as stops. The line fills to the one you're reading. */
export function ContentsLine({ sections, label, row = 46, lead = 0, mark = 0.42, className }: ContentsLineProps) {
  const [active, setActive] = useState(0);
  const start = lead > 0 ? -lead : row / 2;
  const reach = (index: number) => (index + 0.5) * row - start;

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      const page = document.documentElement;
      if (window.innerHeight + window.scrollY >= page.scrollHeight - 4) {
        setActive(sections.length - 1);
        return;
      }
      const current = sections.findLastIndex(({ id }) => {
        const section = document.getElementById(id);
        return section !== null && section.getBoundingClientRect().top <= window.innerHeight * mark;
      });
      setActive(Math.max(0, current));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [sections, mark]);

  return (
    <nav aria-label={label} className={cn('sticky top-[110px] text-lg', className)}>
      <span
        aria-hidden
        className="absolute left-3 w-2.5 bg-track"
        style={{ top: start, height: reach(sections.length - 1) }}
      />
      <motion.span
        aria-hidden
        className="absolute left-3 w-2.5 bg-line"
        style={{ top: start }}
        initial={{ height: 0 }}
        animate={{ height: reach(active) }}
        transition={springs.gentle}
      />
      <ol>
        {sections.map((section, i) => {
          const isActive = i === active;
          return (
            <li key={section.id} style={{ height: row }}>
              <a
                href={`#${section.id}`}
                aria-current={isActive ? 'location' : undefined}
                className={cn(
                  'flex h-full items-center gap-4 rounded-lg pl-[5px] font-display transition-colors',
                  isActive ? 'font-bold' : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                <motion.span
                  aria-hidden
                  className={cn(
                    'relative h-6 w-6 shrink-0 rounded-full border-[5px] transition-colors duration-300',
                    i <= active ? 'border-line' : 'border-track',
                    isActive ? 'bg-[hsl(var(--stop))]' : i < active ? 'bg-line' : 'bg-background',
                  )}
                  animate={{ scale: isActive ? 1.2 : 1 }}
                  transition={springs.bouncy}
                />
                {section.label}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
