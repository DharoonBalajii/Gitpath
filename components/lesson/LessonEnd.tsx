'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { LinePath } from '@/components/line/LinePath';
import { Burst } from '@/components/motion/Burst';
import { CountUp } from '@/components/motion/CountUp';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { Button } from '@/components/ui/button';
import type { LineColor } from '@/lib/line/colors';
import type { Point } from '@/lib/line/geometry';
import { motionTokens, springs } from '@/lib/motion-tokens';
import type { GeneratedQuiz } from '@/lib/types/index';
import { cn } from '@/lib/utils/cn';
import { QuizBlock, type QuizScore } from './QuizBlock';

type Finish =
  | { status: 'todo' }
  | { status: 'saving' }
  | { status: 'failed'; quiz: QuizScore | null }
  | { status: 'done'; xp: number; quiz: QuizScore | null; newLevel: number | null };

export interface NextStep {
  /** Said above the title, such as "Next stop" */
  label: string;
  title: string;
  button: string;
  href: string;
}

interface LessonEndProps {
  /** Without an id nothing is saved, as in the demo */
  lessonId?: string;
  xpReward: number;
  quizzes: GeneratedQuiz[];
  quizIds?: string[];
  /** The colour of this lesson's module */
  line: LineColor;
  /** Finished on an earlier visit */
  alreadyDone: boolean;
  /** The only lesson left to do in its course */
  completesCourse: boolean;
  /** The learner's level when the page loaded */
  level?: number;
  next: NextStep;
}

/** The quiz, then the point where this lesson joins the main line. */
export function LessonEnd({
  lessonId, xpReward, quizzes, quizIds, line, level, ...page
}: LessonEndProps) {
  const router = useRouter();
  const [finish, setFinish] = useState<Finish>({ status: 'todo' });
  // Kept from the first render: the page refreshes behind the celebration, and
  // by then this lesson counts as done and there may be nowhere left to go
  const [{ alreadyDone: wasDone, completesCourse, next }] = useState(page);

  const complete = async (quiz: QuizScore | null) => {
    if (wasDone || finish.status === 'done' || finish.status === 'saving') return;
    if (!lessonId) {
      setFinish({ status: 'done', xp: xpReward + (quiz?.xp ?? 0), quiz, newLevel: null });
      return;
    }

    setFinish({ status: 'saving' });
    try {
      const response = await fetch('/api/progress/complete-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId, quizXp: quiz?.xp ?? 0 }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error ?? 'Not saved');

      const { alreadyCompleted, newLevel } = result.data;
      setFinish({
        status: 'done',
        xp: (alreadyCompleted ? 0 : xpReward) + (quiz?.xp ?? 0),
        quiz,
        newLevel: level !== undefined && newLevel > level ? newLevel : null,
      });
      // So the course map and dashboard are up to date when you go back
      router.refresh();
    } catch {
      setFinish({ status: 'failed', quiz });
    }
  };

  return (
    <>
      {quizzes.length > 0 && (
        <section id="quiz" aria-labelledby="quiz-title">
          <h2 id="quiz-title" className="display-md">
            Quiz
          </h2>
          <p className="mb-5 mt-2 text-lg text-muted-foreground">
            {wasDone
              ? 'You’ve finished this lesson, so this one’s just for practice.'
              : 'Get through this to complete the lesson. Every right answer earns XP.'}
          </p>
          <QuizBlock quizzes={quizzes} quizIds={quizIds} onComplete={complete} />
        </section>
      )}

      <FinishPanel
        finish={finish}
        wasDone={wasDone}
        completesCourse={completesCourse}
        hasQuiz={quizzes.length > 0}
        xpReward={xpReward}
        line={line}
        next={next}
        onComplete={complete}
      />
    </>
  );
}

function FinishPanel({
  finish, wasDone, completesCourse, hasQuiz, xpReward, line, next, onComplete,
}: {
  finish: Finish;
  wasDone: boolean;
  completesCourse: boolean;
  hasQuiz: boolean;
  xpReward: number;
  line: LineColor;
  next: NextStep;
  onComplete: (quiz: QuizScore | null) => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const done = finish.status === 'done';

  const bringIntoView = useCallback(() => panelRef.current?.scrollIntoView({ block: 'center' }), []);
  // Saving, failed or done: each has something to say, and it may be below the window
  useEffect(() => {
    if (finish.status !== 'todo') bringIntoView();
  }, [finish.status, bringIntoView]);

  return (
    <section
      ref={panelRef}
      id="finish"
      aria-label="Finish"
      className={cn(
        'relative overflow-hidden rounded-3xl border-2 bg-card transition-colors duration-300',
        done ? 'border-primary delay-700' : 'border-border',
      )}
    >
      <MergeArt line={line} merged={wasDone} />

      {/* Yellow spreads out from the point where the lines meet */}
      {done && (
        <motion.div
          aria-hidden
          className="on-yellow absolute -inset-0.5 bg-primary"
          initial={reduceMotion ? false : { clipPath: `circle(0px at 50% ${JOIN_Y}px)` }}
          animate={{ clipPath: `circle(1200px at 50% ${JOIN_Y}px)` }}
          transition={{ duration: 0.9, delay: 0.25, ease: motionTokens.easing.inOut }}
        >
          <MergeArt line={line} merged celebrate={completesCourse ? 'course' : 'lesson'} />
        </motion.div>
      )}

      <div className="relative px-6 pb-10 text-center sm:px-10 sm:pb-12" style={{ paddingTop: JOIN_Y + 58 }}>
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              className="on-yellow text-primary-foreground"
              initial={{ opacity: 0, y: motionTokens.distance.lg }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ ...springs.gentle, delay: 0.55 }}
            >
              <Celebration
                title={completesCourse ? 'Course complete' : 'Lesson complete'}
                xp={finish.xp}
                summary={summaryOf(finish.quiz, finish.newLevel, completesCourse)}
                onShow={bringIntoView}
              />
              <NextCard next={next} />
            </motion.div>
          ) : (
            <motion.div key="todo" exit={{ opacity: 0 }} transition={{ duration: motionTokens.duration.fast }}>
              <Todo {...{ finish, wasDone, hasQuiz, xpReward, next, onComplete }} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function Celebration({
  title, xp, summary, onShow,
}: {
  title: string;
  xp: number;
  summary: string;
  onShow: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The button that had focus is gone, so carry on from here
    titleRef.current?.focus({ preventScroll: true });
    // The panel is taller than it was a moment ago
    onShow();
  }, [onShow]);

  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className="display-lg outline-none">
        {title}
      </h2>
      {xp > 0 && (
        <p className="mt-3 font-display text-6xl font-extrabold leading-none tracking-tight sm:text-7xl">
          +<CountUp value={xp} delay={0.7} duration={1.2} />
          <span className="ml-2 text-3xl sm:text-4xl">XP</span>
        </p>
      )}
      <p className="mt-4 text-lg">{summary}</p>
    </>
  );
}

function Todo({
  finish, wasDone, hasQuiz, xpReward, next, onComplete,
}: {
  finish: Finish;
  wasDone: boolean;
  hasQuiz: boolean;
  xpReward: number;
  next: NextStep;
  onComplete: (quiz: QuizScore | null) => void;
}) {
  if (wasDone) {
    return (
      <>
        <h2 className="display-md">You&rsquo;ve finished this lesson</h2>
        <NextCard next={next} />
      </>
    );
  }

  if (finish.status === 'failed') return <SaveFailed onRetry={() => onComplete(finish.quiz)} />;

  const saving = finish.status === 'saving';
  if (saving && hasQuiz) {
    return (
      <div role="status">
        <h2 className="display-md">Saving your progress</h2>
        <p className="mt-2 text-lg text-muted-foreground">This only takes a moment.</p>
      </div>
    );
  }

  return (
    <>
      <h2 className="display-md">{hasQuiz ? 'Finish the quiz to get here' : 'That’s the end of this lesson'}</h2>
      <p className="mx-auto mt-2 max-w-md text-lg text-muted-foreground">
        {hasQuiz
          ? `Completing the lesson earns ${xpReward} XP on top of what you get in the quiz.`
          : `Mark it as done to earn ${xpReward} XP and move along the line.`}
      </p>
      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        {!hasQuiz && (
          <Button size="lg" onClick={() => onComplete(null)} disabled={saving}>
            <Check strokeWidth={3} /> {saving ? 'Saving' : 'Complete lesson'}
          </Button>
        )}
        <Button variant="ghost" size="lg" asChild>
          <Link href={next.href}>
            {hasQuiz ? 'Skip for now' : 'Skip'} <ArrowRight />
          </Link>
        </Button>
      </div>
    </>
  );
}

function SaveFailed({ onRetry }: { onRetry: () => void }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The button that led here is gone, so carry on from the message
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), []);

  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className="display-md outline-none">
        Your progress didn&rsquo;t save
      </h2>
      <p className="mt-2 text-lg text-muted-foreground">Check your connection, then try again.</p>
      <Button size="lg" className="mt-6" onClick={onRetry}>
        Try again
      </Button>
    </>
  );
}

function NextCard({ next }: { next: NextStep }) {
  return (
    <div className="mx-auto mt-8 flex max-w-xl flex-col gap-5 rounded-2xl bg-ink p-5 text-left text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <p className="text-white/75">{next.label}</p>
        <p className="font-display text-xl font-bold leading-tight">{next.title}</p>
      </div>
      <Button size="lg" className="shrink-0" asChild>
        <Link href={next.href}>
          {next.button} <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}

function summaryOf(quiz: QuizScore | null, newLevel: number | null, completesCourse: boolean): string {
  const parts = [];
  if (completesCourse) parts.push('That was the last lesson to do.');
  if (quiz) parts.push(quiz.correct === quiz.total ? 'Every answer right.' : `${quiz.correct} of ${quiz.total} right.`);
  if (newLevel) parts.push(`You’ve reached level ${newLevel}.`);
  return parts.join(' ') || 'One more stop behind you.';
}

/* ─── The drawing ────────────────────────────────────────────────────────── */

/** How far down the panel the lines meet */
const JOIN_Y = 84;
const ART_WIDTH = 1600;
const MID = ART_WIDTH / 2;
const branch: Point[] = [[0, 22], [MID - 62, 22], [MID, JOIN_Y]];
/** The rest of the lines, which arrive when a whole course is done */
const otherBranches: Point[][] = [
  [[ART_WIDTH, 22], [MID + 62, 22], [MID, JOIN_Y]],
  [[0, 50], [MID - 34, 50], [MID, JOIN_Y]],
  [[ART_WIDTH, 50], [MID + 34, 50], [MID, JOIN_Y]],
];
const ALL_LINES: readonly LineColor[] = ['tomato', 'sky', 'green', 'orchid'];

/** This module's branch coming in along the top and merging into the main line. */
function MergeArt({
  line, merged, celebrate,
}: {
  line: LineColor;
  merged: boolean;
  celebrate?: 'lesson' | 'course';
}) {
  const arriving = celebrate === 'course' ? ALL_LINES.filter((other) => other !== line) : [];

  return (
    <div aria-hidden className="absolute inset-x-0 top-0" style={{ height: JOIN_Y + 50 }}>
      <svg
        width={ART_WIDTH}
        height={JOIN_Y + 50}
        viewBox={`0 0 ${ART_WIDTH} ${JOIN_Y + 50}`}
        className="absolute left-1/2 top-0 -translate-x-1/2"
        fill="none"
        strokeWidth={14}
      >
        <path
          data-line="yellow"
          d={`M0 ${JOIN_Y}H${ART_WIDTH}`}
          className={cn(celebrate ? 'stroke-ink' : merged ? 'stroke-line' : 'stroke-track')}
        />
        {arriving.map((other, i) => (
          <LinePath key={other} points={otherBranches[i]!} line={other} width={14} radius={26} time={0.9} delay={0.6 + i * 0.12} />
        ))}
        <LinePath points={branch} line={line} width={14} radius={26} time={1.1} delay={celebrate ? -2 : 0.2} />
      </svg>
      <span
        data-line={celebrate ? undefined : 'yellow'}
        className="absolute left-1/2 -ml-10 -mt-10"
        style={{ top: JOIN_Y }}
      >
        {celebrate ? (
          <motion.span
            className="relative grid h-20 w-20 place-items-center rounded-full bg-ink text-white shadow-[0_0_0_7px_hsl(var(--primary))]"
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ ...springs.bouncy, delay: 0.35 }}
          >
            <Check className="h-10 w-10" strokeWidth={4} />
            <Burst
              count={celebrate === 'course' ? 34 : 22}
              distance={celebrate === 'course' ? 210 : 150}
              delay={celebrate === 'course' ? 1.45 : 0.45}
            />
          </motion.span>
        ) : (
          <span
            className={cn('coin h-20 w-20', !merged && 'coin-idle')}
            style={{ '--background': 'var(--card)' } as React.CSSProperties}
          >
            <Check className="h-9 w-9" strokeWidth={3.5} />
          </span>
        )}
      </span>
    </div>
  );
}
