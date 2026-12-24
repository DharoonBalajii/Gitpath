'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LinePath } from '@/components/line/LinePath';
import type { LineColor } from '@/lib/line/colors';
import type { Point } from '@/lib/line/geometry';

/** Drawn from the outside in. The middle is hidden behind the yellow panel. */
const WIDTH = 2400;
const MID = WIDTH / 2;
const lines: { line: LineColor; points: Point[]; delay: number }[] = [
  { line: 'tomato', points: [[0, 40], [560, 40], [700, 180], [MID, 180]], delay: 0 },
  { line: 'sky', points: [[0, 420], [620, 420], [740, 300], [MID, 300]], delay: 0.15 },
  { line: 'green', points: [[WIDTH, 60], [1810, 60], [1690, 180], [MID, 180]], delay: 0.1 },
  { line: 'orchid', points: [[WIDTH, 400], [1780, 400], [1680, 300], [MID, 300]], delay: 0.25 },
];

/** Every line on the map meets here. */
export function FinalCta() {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.35 });

  return (
    <section ref={ref} className="relative overflow-hidden px-5 pb-28 pt-6 sm:px-8 lg:pb-36">
      {seen && (
        <svg
          aria-hidden
          width={WIDTH}
          height={460}
          viewBox={`0 0 ${WIDTH} 460`}
          className="absolute left-1/2 top-0 hidden -translate-x-1/2 md:block"
        >
          {lines.map((item) => (
            <LinePath key={item.line} {...item} width={14} radius={40} time={1.1} />
          ))}
        </svg>
      )}
      <div className="relative mx-auto max-w-3xl rounded-[2rem] bg-primary px-6 py-16 text-center text-primary-foreground sm:px-14 sm:py-20">
        <h2 className="display-lg">Pick a repo you&rsquo;ve always wondered about.</h2>
        <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed">
          Paste its link and your first lesson is on the way.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Button size="lg" variant="ink" asChild>
            <Link href="/login">
              Start learning free <ArrowRight />
            </Link>
          </Button>
          <Link
            href="/demo/lesson"
            className="rounded-lg px-3 py-2 font-display text-lg font-semibold underline decoration-2 underline-offset-4 hover:decoration-4"
          >
            Try the demo lesson
          </Link>
        </div>
      </div>
    </section>
  );
}
