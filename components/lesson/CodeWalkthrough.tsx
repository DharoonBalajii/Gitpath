'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Footprints, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { motionTokens } from '@/lib/motion-tokens';
import type { CodeSnippet } from '@/lib/types/index';
import { splitFilename } from '@/lib/utils/code';
import { CodeBlock } from './CodeBlock';
import { InlineCode } from './InlineCode';
import { StepStops } from './StepStops';

const MODES = [
  { value: 'stacked', label: 'All at once', icon: Layers },
  { value: 'stepped', label: 'Step by step', icon: Footprints },
] as const;

/** Two ways to read the code: everything on the page, or one step at a time. */
export function CodeWalkthrough({ snippets }: { snippets: CodeSnippet[] }) {
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('stacked');

  if (snippets.length === 0) return null;
  // With a single snippet there's nothing to step through
  if (snippets.length === 1) return <Snippet snippet={snippets[0]!} />;

  return (
    <div>
      <Segmented label="How to read the code" options={MODES} value={mode} onChange={setMode} className="mb-6" />
      {mode === 'stacked' ? (
        <div className="animate-rise space-y-10">
          {snippets.map((snippet, i) => (
            <Snippet key={i} snippet={snippet} />
          ))}
        </div>
      ) : (
        <Stepper snippets={snippets} />
      )}
    </div>
  );
}

function Snippet({ snippet }: { snippet: CodeSnippet }) {
  const { path, line } = splitFilename(snippet.filename);
  return (
    <div>
      {snippet.explanation && (
        <p className="mb-4 text-[1.0625rem] leading-[1.75]">
          <InlineCode>{snippet.explanation}</InlineCode>
        </p>
      )}
      <CodeBlock
        code={snippet.code}
        language={snippet.language}
        filename={path}
        firstLine={line}
        highlight={snippet.highlight}
      />
    </div>
  );
}

function Stepper({ snippets }: { snippets: CodeSnippet[] }) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const current = snippets[step]!;
  const last = snippets.length - 1;

  const go = (to: number) => {
    setDirection(to > step ? 1 : -1);
    setStep(Math.min(last, Math.max(0, to)));
  };

  return (
    <div className="animate-rise">
      <StepStops count={snippets.length} current={step} onPick={go} className="mb-5" />

      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={slide}
            initial="enter"
            animate="here"
            exit="leave"
            transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.out }}
          >
            <Snippet snippet={current} />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex justify-between">
        <Button variant="outline" onClick={() => go(step - 1)} disabled={step === 0}>
          <ArrowLeft /> Back
        </Button>
        <Button variant="outline" onClick={() => go(step + 1)} disabled={step === last}>
          Next step <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

/** Moves in from the side you're heading towards. */
const slide = {
  enter: (direction: number) => ({ opacity: 0, x: direction * motionTokens.distance.lg }),
  here: { opacity: 1, x: 0 },
  leave: (direction: number) => ({ opacity: 0, x: -direction * motionTokens.distance.lg }),
};
