'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { QuizBlock } from '@/components/lesson/QuizBlock';
import type { Practice } from '@/lib/learning/practice';

/** A round of questions, and another when it's done. */
export function PracticeSession({ practice: offered }: { practice: Practice }) {
  const router = useRouter();
  // Kept apart from what the page offers, which changes with every answer
  const [practice, setPractice] = useState(offered);
  const [round, setRound] = useState(1);
  const [wantsMore, setWantsMore] = useState(false);
  const [isLoading, startTransition] = useTransition();

  useEffect(() => {
    if (!wantsMore || isLoading) return;
    setWantsMore(false);
    setPractice(offered);
    setRound((n) => n + 1);
  }, [wantsMore, isLoading, offered]);

  const { questions, reviews, due } = practice;
  if (!questions.length) {
    return (
      <p className="rounded-2xl border-2 border-dashed border-border px-6 py-10 text-center text-lg text-muted-foreground">
        That was every question we have for now. The ones you&rsquo;ve answered come back when you&rsquo;re about to forget them.
      </p>
    );
  }

  return (
    <div>
      <p className="mb-4 text-muted-foreground">{describe(questions.length, reviews, due)}</p>
      <QuizBlock
        key={round}
        questions={questions}
        isNextRound={round > 1}
        // What's below shows what these answers changed
        onComplete={() => router.refresh()}
        again={{
          label: isLoading ? 'Picking questions' : 'More questions',
          busy: isLoading,
          onClick: () => {
            setWantsMore(true);
            startTransition(() => router.refresh());
          },
        }}
      />
    </div>
  );
}

function describe(total: number, reviews: number, due: number): string {
  const fresh = total - reviews;
  if (!reviews) return `${total === 1 ? 'One new question' : `${total} new questions`}. The ones you miss come back tomorrow.`;
  const again = `${reviews === 1 ? 'One' : reviews} from before, so ${reviews === 1 ? 'it sticks' : 'they stick'}`;
  if (fresh) return `${again}, and ${fresh === 1 ? 'a new one' : `${fresh} new ones`}.`;
  return due > reviews ? `${again}. ${due - reviews} more are waiting after this.` : `${again}.`;
}
