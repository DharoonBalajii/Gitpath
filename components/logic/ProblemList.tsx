'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, CircleHelp } from 'lucide-react';
import { InlineCode } from '@/components/lesson/InlineCode';
import type { Suggestion } from '@/lib/learning/types';
import { inText } from '@/lib/logic/patterns/names';
import { cn } from '@/lib/utils/cn';

const DIFFICULTY_LINE = { Easy: 'green', Medium: 'yellow', Hard: 'tomato' } as const;

/** LeetCode problems, with what each has to do with the idea. */
export function ProblemList({
  problems, showIdea = false, canMark,
}: {
  problems: Suggestion[];
  /** Say which idea each one is about, for a list with several */
  showIdea?: boolean;
  /** Signed in, so it can be remembered how they went */
  canMark: boolean;
}) {
  return (
    <ul className="space-y-3.5">
      {problems.map((problem) => (
        <Problem key={problem.number} problem={problem} showIdea={showIdea} canMark={canMark} />
      ))}
    </ul>
  );
}

function Problem({ problem, showIdea, canMark }: { problem: Suggestion; showIdea: boolean; canMark: boolean }) {
  const { number, title, url, difficulty, pattern, link, reason } = problem;
  const [status, setStatus] = useState(problem.status);
  const [failed, setFailed] = useState(false);

  /** Shows it at once, and takes it back if it couldn't be saved. */
  const mark = async (picked: 'SOLVED' | 'STUCK') => {
    const before = status;
    const now = status === picked ? null : picked;
    setStatus(now);
    setFailed(false);
    try {
      const response = await fetch(`/api/problems/${number}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: now }),
      });
      if (!response.ok) throw new Error(`Not saved: ${response.status}`);
    } catch {
      setStatus(before);
      setFailed(true);
    }
  };

  return (
    <li className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-display text-lg font-bold leading-snug">
          <a href={url} target="_blank" rel="noreferrer" className="group decoration-2 underline-offset-4 hover:underline">
            <span className="mr-2 font-mono text-sm font-semibold text-muted-foreground">{number}</span>
            {title}
            <ArrowUpRight
              aria-hidden
              className="ml-1 inline h-4 w-4 text-muted-foreground transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
            <span className="sr-only">(opens LeetCode in a new tab)</span>
          </a>
        </h3>
        <span data-line={DIFFICULTY_LINE[difficulty]} className="mt-1 flex shrink-0 items-center gap-1.5 text-sm font-medium">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-line" />
          {difficulty}
        </span>
      </div>
      <p className="mt-1.5 leading-relaxed">{link}.</p>
      {showIdea && (
        <p className="mt-1.5 leading-relaxed text-muted-foreground">
          The idea:{' '}
          <Link href={`/logic/${pattern.id}`} className="font-medium text-foreground underline decoration-2 underline-offset-4 hover:decoration-4">
            {inText(pattern.name)}
          </Link>
          .{' '}{reason && <InlineCode>{reason}</InlineCode>}
        </p>
      )}
      {canMark && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Mark pressed={status === 'SOLVED'} line="green" onClick={() => mark('SOLVED')}>
            <Check aria-hidden strokeWidth={3.5} /> Solved it
          </Mark>
          <Mark pressed={status === 'STUCK'} line="tomato" onClick={() => mark('STUCK')}>
            <CircleHelp aria-hidden strokeWidth={2.75} /> Got stuck
          </Mark>
          {status === 'STUCK' && showIdea && (
            <Link href={`/logic/${pattern.id}`} className="text-sm font-medium underline decoration-2 underline-offset-4 hover:decoration-4">
              Go over the idea again
            </Link>
          )}
          {failed && (
            <p role="alert" className="text-sm font-medium text-destructive">
              That didn&rsquo;t save. Try again.
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Mark({ pressed, line, onClick, children }: { pressed: boolean; line: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      data-line={line}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 font-display text-sm font-semibold transition-colors [&_svg]:h-4 [&_svg]:w-4',
        pressed ? 'border-line bg-line text-line-foreground' : 'border-border text-muted-foreground hover:border-line hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
