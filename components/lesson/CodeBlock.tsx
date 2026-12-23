'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { lineRuns } from '@/lib/utils/code';
import { highlightLines } from '@/lib/utils/highlight';

/** Height of one line of code. The highlight is positioned from it. */
const LINE_HEIGHT = 24;

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  /** Line numbers to highlight. The highlight slides when these change. */
  highlight?: number[];
  /** The number of the first line, for code from the middle of a file */
  firstLine?: number;
  /** Longer code scrolls, and what's highlighted is kept in view */
  maxLines?: number;
  className?: string;
}

export function CodeBlock({ code, language = 'ts', filename, highlight = [], firstLine = 1, maxLines, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => highlightLines(code.replace(/\n$/, ''), language), [code, language]);
  const runs = lineRuns(highlight.map((n) => n - firstLine + 1).filter((n) => n >= 1 && n <= lines.length));
  const isLong = maxLines !== undefined && lines.length > maxLines;

  const [firstRun] = runs;
  const from = firstRun?.from;
  const to = firstRun?.to;
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!isLong || !scroller || from === undefined || to === undefined) return;
    const top = (from - 1) * LINE_HEIGHT;
    const bottom = to * LINE_HEIGHT;
    const room = LINE_HEIGHT * 2;
    if (top - room < scroller.scrollTop || bottom + room > scroller.scrollTop + scroller.clientHeight) {
      // Only this box, not the page around it
      scroller.scrollTo({ top: Math.max(0, (top + bottom - scroller.clientHeight) / 2), behavior: 'smooth' });
    }
  }, [isLong, from, to]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* noop */ }
  };

  return (
    <div className={cn('overflow-hidden rounded-2xl border-2 border-code-border bg-code text-code-foreground', className)}>
      <div className="flex items-center justify-between gap-3 border-b-2 border-code-border py-1.5 pl-4 pr-1.5">
        <span className="flex min-w-0 items-center gap-2 text-code-muted">
          <FileCode2 className="h-4 w-4 shrink-0" />
          <span className="truncate font-mono text-[0.8125rem]">{filename || language}</span>
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-display text-sm font-medium text-code-muted transition-colors hover:bg-white/10 hover:text-code-foreground"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copied ? 'done' : 'copy'}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              {copied ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" />}
            </motion.span>
          </AnimatePresence>
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <div
        ref={scrollerRef}
        className="overflow-auto py-3.5 font-mono text-[0.8125rem]"
        // Half a line more, so it shows that there is more
        style={isLong ? { maxHeight: (maxLines + 0.5) * LINE_HEIGHT + 14 } : undefined}
        tabIndex={0}
        role="group"
        aria-label={`Code from ${filename || language}`}
      >
        <div className="relative w-max min-w-full">
          <AnimatePresence initial={false}>
            {runs.map((run, i) => (
              <motion.span
                key={i}
                aria-hidden
                className="absolute inset-x-0 top-0 border-l-4 border-line bg-line/20"
                initial={{ opacity: 0, y: (run.from - 1) * LINE_HEIGHT, height: (run.to - run.from + 1) * LINE_HEIGHT }}
                animate={{ opacity: 1, y: (run.from - 1) * LINE_HEIGHT, height: (run.to - run.from + 1) * LINE_HEIGHT }}
                exit={{ opacity: 0 }}
                transition={springs.gentle}
              />
            ))}
          </AnimatePresence>
          {lines.map((line, i) => (
            <div key={i} className="relative flex" style={{ height: LINE_HEIGHT, lineHeight: `${LINE_HEIGHT}px` }}>
              <span className="w-12 shrink-0 select-none pr-4 text-right text-code-muted">{firstLine + i}</span>
              <code
                className="flex-1 whitespace-pre pr-6"
                // highlightLines() has escaped everything that isn't its own
                dangerouslySetInnerHTML={{ __html: line || '&nbsp;' }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
