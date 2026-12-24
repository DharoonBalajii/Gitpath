import { ArrowDown } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import type { FlowStep } from '@/lib/lessons/types';
import { flowLines } from '@/lib/utils/flow';
import { InlineCode } from './InlineCode';

/** What is passed from one part of the project to the next, as stops on a line. */
export function FlowLine({ steps }: { steps: FlowStep[] }) {
  return (
    <div className="panel space-y-8 p-6 sm:p-7">
      {flowLines(steps).map((stops, i) => (
        <ol key={i}>
          {stops.map(({ name, label }, j) => (
            <li key={j} className="relative pb-5 pl-11 last:pb-0">
              {label !== null && <span aria-hidden className="absolute bottom-0 left-[7px] top-3 w-2.5 bg-line" />}
              {j > 0 && <span aria-hidden className="absolute left-[7px] top-0 h-2 w-2.5 bg-line" />}
              <span
                aria-hidden
                className="absolute left-0 top-0.5 h-6 w-6 rounded-full border-[5px] border-line bg-[hsl(var(--stop))]"
              />
              <Reveal y={10} delay={j * 40}>
                <p className="font-display text-lg font-bold leading-snug">
                  <InlineCode>{name}</InlineCode>
                </p>
                {label && (
                  <p className="mt-2 flex items-center gap-2 leading-snug text-muted-foreground">
                    <ArrowDown aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">
                      <InlineCode>{label}</InlineCode>
                    </span>
                  </p>
                )}
              </Reveal>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}
