'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { lineRuns } from '@/lib/utils/code';

const KEYWORDS =
  'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|await|async|import|from|export|default|new|class|extends|implements|interface|type|enum|public|private|protected|readonly|static|true|false|null|undefined|void|of|in|typeof|instanceof|try|catch|finally|throw|yield|as|this|super';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Lightweight, dependency-free highlighter for JS/TS. Highlights one line at a
// time (safe: we escape first, then only inject our own <span> tags).
function highlightLine(line: string): string {
  const escaped = escapeHtml(line);
  const pattern = new RegExp(
    `(\\/\\/[^\\n]*)` + // line comment
      `|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)` + // strings
      `|\\b(${KEYWORDS})\\b` + // keywords
      `|\\b(\\d+(?:\\.\\d+)?)\\b`, // numbers
    'g',
  );
  return escaped.replace(pattern, (m, comment, str, kw, num) => {
    if (comment) return `<span class="tok-c">${comment}</span>`;
    if (str) return `<span class="tok-s">${str}</span>`;
    if (kw) return `<span class="tok-k">${kw}</span>`;
    if (num) return `<span class="tok-n">${num}</span>`;
    return m;
  });
}

/** Height of one line of code. The highlight is positioned from it. */
const LINE_HEIGHT = 24;

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  /** Line numbers to highlight, counted from 1. The highlight slides when these change. */
  highlight?: number[];
  className?: string;
}

export function CodeBlock({ code, language = 'ts', filename, highlight = [], className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.replace(/\n$/, '').split('\n');
  const runs = lineRuns(highlight.filter((n) => n >= 1 && n <= lines.length));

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

      <div className="overflow-x-auto py-3.5 font-mono text-[0.8125rem]" tabIndex={0} role="group" aria-label={`Code from ${filename || language}`}>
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
              <span className="w-12 shrink-0 select-none pr-4 text-right text-code-muted">{i + 1}</span>
              <code
                className="flex-1 whitespace-pre pr-6"
                dangerouslySetInnerHTML={{ __html: highlightLine(line) || '&nbsp;' }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
