'use client';

import { memo, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MarkdownCode } from '@/components/lesson/MarkdownCode';
import { Button } from '@/components/ui/button';
import { motionTokens } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { FAILURES, type Exchange } from './use-tutor-chat';

interface TutorExchangeProps {
  exchange: Exchange;
  itemRef?: React.Ref<HTMLLIElement>;
  /** Goes on the spot the line has reached. Only the newest exchange has one. */
  endRef?: React.Ref<HTMLSpanElement>;
  canRetry: boolean;
  onRetry: () => void;
}

/** A question on a yellow sign, and what came back. The conversation draws the line behind it. */
export function TutorExchange({ exchange, itemRef, endRef, canRetry, onRetry }: TutorExchangeProps) {
  const { question, answer, status } = exchange;
  /** Set if the answer didn't finish */
  const ending =
    status === 'failed'
      ? { ...FAILURES[exchange.failure ?? 'server'], button: 'Try again' }
      : status === 'stopped'
        ? { title: 'You stopped this answer', help: null, button: 'Ask again' }
        : null;

  return (
    <li ref={itemRef}>
      <motion.h3
        className="rounded-2xl bg-primary px-4 py-3 text-[1.0625rem] font-semibold leading-snug text-primary-foreground whitespace-pre-wrap [overflow-wrap:anywhere] [text-wrap:wrap]"
        // Only a question that has just been asked comes up from the box below
        initial={status === 'waiting' && { opacity: 0, y: motionTokens.distance.lg }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: motionTokens.duration.slow, ease: motionTokens.easing.out }}
      >
        <span className="sr-only">You asked: </span>
        {question}
      </motion.h3>

      <div className="mt-4 space-y-5 pl-9">
        {status === 'waiting' && (
          <div className="relative">
            <LineEnd ref={endRef} className="top-0" />
            <Waiting />
          </div>
        )}
        {answer && (
          <div className="relative">
            <Answer text={answer} />
            {!ending && <LineEnd ref={endRef} className="bottom-0" />}
          </div>
        )}
        {ending && (
          <div className="relative">
            <LineEnd ref={endRef} className="top-0" />
            <p className="font-display text-lg font-semibold leading-[1.65rem]">{ending.title}</p>
            {ending.help && <p className="mt-1 leading-relaxed text-muted-foreground">{ending.help}</p>}
            <Button
              type="button"
              size="sm"
              variant={status === 'failed' && endRef ? 'default' : 'outline'}
              className="mt-4"
              disabled={!canRetry}
              onClick={onRetry}
            >
              <RotateCcw aria-hidden strokeWidth={2.75} /> {ending.button}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

/** An empty box, one line of text tall, for measuring where the line should stop. */
export function LineEnd({ ref, className }: { ref?: React.Ref<HTMLSpanElement>; className: string }) {
  return <span ref={ref} aria-hidden className={cn('pointer-events-none absolute left-0 h-[1.65rem] w-px', className)} />;
}

/** Says so when an answer is taking a while, because one from a small model can. */
function Waiting() {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <p className="leading-[1.65rem] text-muted-foreground">
      {isSlow ? 'Still working. This can take a minute.' : 'Working on an answer'}
    </p>
  );
}

/** Kept from rendering again until its own text changes: every piece of a new answer updates the whole panel. */
const Answer = memo(function Answer({ text }: { text: string }) {
  return (
    <div className="lesson-text text-base leading-[1.65rem] [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>
        {text}
      </ReactMarkdown>
    </div>
  );
});

const Heading: Components['h1'] = ({ children }) => <h4>{children}</h4>;

/** The tutor's words can't be trusted with everything Markdown can do. */
const markdown: Components = {
  // The question is an h3
  h1: Heading,
  h2: Heading,
  h3: Heading,
  pre: MarkdownCode,
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
  // It often links to files by name, which would go nowhere
  a: ({ href, children }) =>
    /^https?:\/\//.test(href ?? '') ? (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  // Loading a picture would tell another site who's reading
  img: ({ alt }) => <>{alt}</>,
};
