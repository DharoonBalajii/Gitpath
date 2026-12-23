'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { Reveal } from '@/components/Reveal';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';

const services = ['Gitpath', 'Docs', 'Videos'] as const;

/** Whether each service covers it, in the order of `services` */
const rows: { label: string; stops: readonly [boolean, boolean, boolean] }[] = [
  { label: 'Explains this repo’s own code', stops: [true, false, false] },
  { label: 'Quizzes you as you go', stops: [true, false, false] },
  { label: 'Picks LeetCode problems to match', stops: [true, false, false] },
  { label: 'Tracks the ideas you’ve mastered', stops: [true, false, false] },
  { label: 'Answers questions about the repo', stops: [true, false, false] },
  { label: 'Works for any public repo', stops: [true, false, false] },
  { label: 'Free to use', stops: [true, true, true] },
];

const ROW = 64;

/** A stopping pattern, like the ones on station platforms: a dot means the line stops there. */
export function Compare() {
  const ref = useRef<HTMLTableElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });

  return (
    <section id="compare" className="px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-[1176px] gap-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-20">
        <Reveal>
          <h2 className="display-lg">Why not just read the docs?</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Docs tell you how to use a project. Gitpath shows you how it was built. Here’s where each one stops.
          </p>
        </Reveal>

        <table ref={ref} className="w-full border-collapse">
          <caption className="sr-only">What Gitpath, docs and video tutorials each cover</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Feature</span>
              </th>
              {services.map((service, i) => (
                <th
                  key={service}
                  scope="col"
                  className={cn(
                    'w-[3.6rem] pb-4 text-center font-display text-sm sm:w-28 sm:text-lg',
                    i === 0 ? 'font-extrabold' : 'font-medium text-muted-foreground',
                  )}
                >
                  {service}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={row.label} className="group border-t-2 border-border">
                <th
                  scope="row"
                  className="py-0 pr-3 text-left font-medium leading-snug sm:text-lg"
                  style={{ height: ROW }}
                >
                  {row.label}
                </th>
                {row.stops.map((stops, s) => (
                  <td key={services[s]} data-line="yellow" className="relative p-0 text-center">
                    <motion.span
                      aria-hidden
                      className={cn(
                        'absolute -bottom-0.5 left-1/2 top-0 -ml-[5px] w-2.5 origin-top',
                        s === 0 ? 'bg-line' : 'bg-track',
                      )}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: seen ? 1 : 0 }}
                      transition={{ duration: 0.16, delay: r * 0.14 + s * 0.1, ease: 'linear' }}
                    />
                    {stops && (
                      <motion.span
                        aria-hidden
                        className={cn(
                          'relative mx-auto block rounded-full border-[5px]',
                          s === 0
                            ? 'h-7 w-7 border-[hsl(var(--stop-ring))] bg-[hsl(var(--stop))]'
                            : 'h-6 w-6 border-track bg-background',
                        )}
                        initial={{ scale: 0 }}
                        animate={{ scale: seen ? 1 : 0 }}
                        transition={{ ...springs.bouncy, delay: r * 0.14 + s * 0.1 + motionTokens.duration.fast }}
                      />
                    )}
                    <span className="sr-only">{stops ? 'Yes' : 'No'}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
