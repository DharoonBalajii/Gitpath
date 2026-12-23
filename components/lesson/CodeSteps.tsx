'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CodeStep } from '@/lib/lessons/types';
import { CodeBlock } from './CodeBlock';
import { InlineCode } from './InlineCode';
import { StepStops } from './StepStops';

/** A function explained one part at a time, with the lines that each part is about lit up. */
export function CodeSteps({
  code, language, filename, steps,
}: {
  code: string;
  language: string;
  filename: string;
  steps: CodeStep[];
}) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = steps.length - 1;
  if (!step) return <CodeBlock code={code} language={language} filename={filename} />;

  const lines = Array.from({ length: step.to - step.from + 1 }, (_, i) => step.from + i);
  return (
    <div>
      <CodeBlock code={code} language={language} filename={filename} highlight={lines} maxLines={22} />
      <div className="panel mt-4 p-5 sm:p-6">
        {steps.length > 1 && <StepStops count={steps.length} current={index} onPick={setIndex} className="mb-5" />}
        {/* All steps take up the same room, so the buttons stay under the finger */}
        <div className="grid" aria-live="polite">
          {steps.map(({ from, to, title, text }, i) => (
            <div key={i} className={i === index ? 'animate-fade-in [grid-area:1/1]' : 'invisible [grid-area:1/1]'} aria-hidden={i !== index}>
              <h3 className="display-sm">{title || `Part ${i + 1}`}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">{from === to ? `Line ${from}` : `Lines ${from} to ${to}`}</p>
              <p className="mt-2 text-[1.0625rem] leading-relaxed">
                <InlineCode>{text}</InlineCode>
              </p>
            </div>
          ))}
        </div>
        {steps.length > 1 && (
          <div className="mt-5 flex justify-between">
            <Button variant="outline" onClick={() => setIndex(index - 1)} disabled={index === 0}>
              <ArrowLeft /> Back
            </Button>
            <Button variant="outline" onClick={() => setIndex(index + 1)} disabled={index === last}>
              Next part <ArrowRight />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
