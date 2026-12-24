'use client';

import { useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CornerDownRight, Eye } from 'lucide-react';
import { InlineCode } from '@/components/lesson/InlineCode';
import { Button } from '@/components/ui/button';
import type { Feedback } from '@/lib/lessons/feedback';
import { springs } from '@/lib/motion-tokens';
import { sayProblem } from '@/lib/utils/ai-problems';
import { EXPLANATION_LENGTH } from '@/lib/utils/explanation';

const VERDICTS: Record<Feedback['verdict'], { title: string; line: string }> = {
  GOT_IT: { title: 'You’ve got it', line: 'green' },
  ALMOST: { title: 'You’re almost there', line: 'sky' },
  NOT_YET: { title: 'Not there yet', line: 'tomato' },
};

/** People explain a function themselves, and hear how well that matches what it does. */
export function ExplainIt({ lessonId }: { lessonId: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const length = text.trim().length;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || length < EXPLANATION_LENGTH.min) return;
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch(`/api/lessons/${lessonId}/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const result = await response.json();
      if (result.success) {
        setFeedback(result.data);
        // After it's on the page
        requestAnimationFrame(() => feedbackRef.current?.focus({ preventScroll: true }));
      } else {
        const { title, help } = sayProblem(result.code, 'feedback');
        setProblem(response.status === 503 ? `${title}. ${help}` : result.error);
      }
    } catch {
      setProblem('That didn’t send. Check your connection, then try again.');
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="panel overflow-hidden">
      <div className="p-5 sm:p-7">
        <label htmlFor={id} className="font-display text-lg font-semibold">
          What does it do, and how does it get there?
        </label>
        <textarea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={busy}
          maxLength={EXPLANATION_LENGTH.max}
          rows={5}
          aria-describedby={`${id}-help`}
          className="mt-3 w-full rounded-2xl border-2 border-input bg-background p-4 text-[1.0625rem] leading-relaxed"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p id={`${id}-help`} className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
            Don&rsquo;t look at the code while you write. Two or three sentences are plenty.
          </p>
          <Button type="submit" disabled={busy || length < EXPLANATION_LENGTH.min} className="max-sm:w-full">
            <Eye /> {busy ? 'Reading it' : feedback ? 'Check it again' : 'Check my explanation'}
          </Button>
        </div>
        {problem && (
          <p role="alert" className="mt-3 font-medium text-destructive">
            {problem}
          </p>
        )}
      </div>

      {feedback && !busy && (
        <motion.div
          data-line={VERDICTS[feedback.verdict].line}
          className="border-t-2 border-border bg-line px-5 py-5 text-line-foreground sm:px-7"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={springs.gentle}
        >
          <h3 ref={feedbackRef} tabIndex={-1} className="font-display text-xl font-bold outline-none">
            {VERDICTS[feedback.verdict].title}
            {feedback.xp > 0 && ` (+${feedback.xp} XP)`}
          </h3>
          <div className="mt-2 space-y-2 leading-relaxed">
            {feedback.right && (
              <p className="flex gap-2.5">
                <Check aria-hidden className="mt-1 h-4 w-4 shrink-0" strokeWidth={3.5} />
                <span className="min-w-0">
                  <InlineCode>{feedback.right}</InlineCode>
                </span>
              </p>
            )}
            {feedback.missing && (
              <p className="flex gap-2.5">
                <CornerDownRight aria-hidden className="mt-1 h-4 w-4 shrink-0" strokeWidth={3} />
                <span className="min-w-0">
                  <InlineCode>{feedback.missing}</InlineCode>
                </span>
              </p>
            )}
            {feedback.nudge && (
              <p className="pt-1 font-semibold">
                <InlineCode>{feedback.nudge}</InlineCode>
              </p>
            )}
          </div>
        </motion.div>
      )}
    </form>
  );
}
