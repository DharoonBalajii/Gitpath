'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import { ArrowRight, BookOpen, Code2, Dumbbell, Flame, HelpCircle, Lightbulb, Play, RotateCcw, Zap } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import { CodeBlock } from '@/components/lesson/CodeBlock';
import { InlineCode } from '@/components/lesson/InlineCode';
import { QuizOption, type OptionState } from '@/components/lesson/QuizOption';
import { CountUp } from '@/components/motion/CountUp';
import { PlayerProvider } from '@/components/logic/player-context';
import { ProblemList } from '@/components/logic/ProblemList';
import { TracePlayer } from '@/components/logic/TracePlayer';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import type { Suggestion } from '@/lib/learning/types';
import type { LineColor } from '@/lib/line/colors';
import type { LogicRun, PlacedQuestion } from '@/lib/logic/questions';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';

/** What only the server can look up */
interface TourContent {
  run: LogicRun;
  /** About the same function */
  question: PlacedQuestion;
  problems: Suggestion[];
}

interface TourStop {
  title: string;
  body: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  line: LineColor;
  Demo: (content: TourContent) => React.ReactNode;
}

const stops: TourStop[] = [
  {
    title: 'Start with the why',
    body: 'Each lesson opens with what a file is for and why it was written that way, plus an everyday comparison to hang it on.',
    icon: BookOpen,
    line: 'tomato',
    Demo: OverviewDemo,
  },
  {
    title: 'Walk through the real code',
    body: 'Snippets come straight from the repo. The lines that matter are highlighted and explained one step at a time.',
    icon: Code2,
    line: 'sky',
    Demo: CodeDemo,
  },
  {
    title: 'Watch it run',
    body: 'Go through the function one step at a time and see every value change. Then try values of your own.',
    icon: Play,
    line: 'orchid',
    Demo: RunDemo,
  },
  {
    title: 'Check it stuck',
    body: 'Quizzes ask what the code does, and what a small change would do to it. Go on, try this one.',
    icon: HelpCircle,
    line: 'green',
    Demo: QuizDemo,
  },
  {
    title: 'Take it to LeetCode',
    body: 'Most code is built on a few dozen ideas. When you’ve met one in your code, or missed a question about it, you get problems that need it.',
    icon: Dumbbell,
    line: 'tomato',
    Demo: LeetCodeDemo,
  },
  {
    title: 'Bank the progress',
    body: 'Lessons and quizzes earn XP, levels and streaks. What you miss comes back a day later, until each idea is mastered.',
    icon: Zap,
    line: 'yellow',
    Demo: ProgressDemo,
  },
];

/** One lesson from top to bottom. The line fills to wherever you have scrolled. */
export function LessonTour(content: TourContent) {
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 60%', 'end 60%'] });

  return (
    <section id="features" className="border-y-2 border-border bg-muted/60 px-5 pt-24 sm:px-8 lg:pt-32">
      <div className="mx-auto max-w-[1176px]">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="display-lg">Inside a lesson</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Every lesson runs along the same line, so you always know what comes next.
          </p>
        </Reveal>

        <ol ref={listRef} className="relative mt-8 pb-10 lg:mt-12">
          <span aria-hidden className="absolute inset-y-0 left-[17px] w-2.5 bg-track lg:left-1/2 lg:-ml-[5px]" />
          <motion.span
            aria-hidden
            className="absolute inset-y-0 left-[17px] w-2.5 origin-top bg-primary lg:left-1/2 lg:-ml-[5px]"
            style={{ scaleY: scrollYProgress }}
          />
          {stops.map((stop, i) => (
            <TourRow key={stop.title} stop={stop} content={content} flipped={i % 2 === 1} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function TourRow({ stop, content, flipped }: { stop: TourStop; content: TourContent; flipped: boolean }) {
  const { title, body, icon: Icon, line, Demo } = stop;
  const stopRef = useRef<HTMLSpanElement>(null);
  const [reached, setReached] = useState(false);

  // Finishes exactly when this stop crosses the point the line has filled to
  const { scrollYProgress } = useScroll({ target: stopRef, offset: ['start end', 'center 60%'] });
  useMotionValueEvent(scrollYProgress, 'change', (p) => setReached(p >= 1));

  return (
    <li
      data-line={line}
      className="relative grid gap-6 py-10 pl-[4.25rem] lg:grid-cols-2 lg:items-center lg:gap-[9rem] lg:py-14 lg:pl-0"
    >
      <span
        ref={stopRef}
        aria-hidden
        className="absolute left-0 top-10 h-11 w-11 lg:left-1/2 lg:top-1/2 lg:-ml-8 lg:-mt-8 lg:h-16 lg:w-16"
      >
        <motion.span
          className={cn(
            'grid h-full w-full place-items-center rounded-full border-4 transition-colors duration-300 lg:border-[6px]',
            reached ? 'border-line bg-line text-line-foreground' : 'border-track bg-background text-muted-foreground',
          )}
          animate={{ scale: reached ? 1 : 0.8 }}
          transition={springs.bouncy}
        >
          <Icon className="h-5 w-5 lg:h-7 lg:w-7" strokeWidth={2.5} />
        </motion.span>
      </span>

      <Reveal className={cn('lg:max-w-md', flipped ? 'lg:order-2' : 'lg:justify-self-end lg:text-right')}>
        <h3 className="display-md">{title}</h3>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{body}</p>
      </Reveal>
      <Reveal delay={90} className="min-w-0">
        <Demo {...content} />
      </Reveal>
    </li>
  );
}

/* ─── Demos: small working versions of what's in a lesson ────────────────── */

function OverviewDemo() {
  return (
    <div className="panel p-6">
      <p className="font-display text-xl font-semibold leading-snug">
        This file is the <mark className="rounded bg-line px-1 text-line-foreground">front door</mark> of the
        whole pipeline.
      </p>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        It checks the request, makes sure the same repo is never imported twice, then leaves the slow work to run
        in the background.
      </p>
      <div className="mt-5 flex gap-3.5 rounded-xl bg-muted p-4">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-line" strokeWidth={2.5} />
        <p className="leading-relaxed">
          Like the front desk of a dry cleaner: you get your ticket straight away, and the cleaning happens out
          back.
        </p>
      </div>
    </div>
  );
}

const walkthrough = {
  filename: 'app/api/repositories/route.ts',
  code: `const existing = await db.repository.findUnique({
  where: { fullName },
});
if (existing) {
  return NextResponse.json({ data: existing });
}

const repository = await db.repository.create({ data });
await startImport(repository.id);`,
  steps: [
    { lines: [1, 2, 3], note: 'First, look for the repo in the database.' },
    { lines: [4, 5, 6], note: 'Already imported? Return it and stop here.' },
    { lines: [8, 9], note: 'Otherwise save it and start the slow work.' },
  ],
};

function CodeDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const { steps, code, filename } = walkthrough;
  const current = steps[step]!;

  useEffect(() => {
    if (!inView || reduceMotion) return;
    const timer = setTimeout(() => setStep((s) => (s + 1) % steps.length), 3200);
    return () => clearTimeout(timer);
  }, [inView, reduceMotion, step, steps.length]);

  return (
    <div ref={ref}>
      <CodeBlock code={code} filename={filename} highlight={current.lines} />
      <div className="mt-3 flex min-h-[3.5rem] items-center gap-3.5 rounded-2xl bg-line px-5 py-3 font-display text-lg font-semibold leading-snug text-line-foreground">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={step}
            initial={{ opacity: 0, y: motionTokens.distance.sm }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -motionTokens.distance.sm }}
            transition={{ duration: motionTokens.duration.fast }}
          >
            {current.note}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** A real example, followed by the same player that is in every lesson about logic */
function RunDemo({ run }: TourContent) {
  return (
    <PlayerProvider>
      <TracePlayer run={run} filename="Counting votes" />
    </PlayerProvider>
  );
}

function LeetCodeDemo({ problems }: TourContent) {
  return (
    <>
      <ProblemList problems={problems} canMark={false} />
      <Link
        href="/logic"
        className="group mt-5 inline-flex items-center gap-1.5 font-display font-semibold underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4"
      >
        See all the ideas
        <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1" />
      </Link>
    </>
  );
}

function QuizDemo({ question: { question, options, answer, notes, explanation, optionsAreCode } }: TourContent) {
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === answer;

  const stateOf = (option: number): OptionState => {
    if (picked === null) return 'idle';
    if (option === answer) return 'correct';
    return option === picked ? 'wrong' : 'dimmed';
  };

  return (
    <div className="panel overflow-hidden">
      <div className="p-5 sm:p-6">
        <p className="font-display text-lg font-semibold leading-snug">
          <InlineCode>{question}</InlineCode>
        </p>
        <div className="mt-4 space-y-2.5">
          {options.map((option, i) => (
            <QuizOption key={option} number={i + 1} state={stateOf(i)} celebrate={i === picked} onSelect={() => setPicked(i)}>
              {optionsAreCode ? <code className="font-mono text-[0.9375rem] [overflow-wrap:anywhere]">{option}</code> : option}
            </QuizOption>
          ))}
        </div>
      </div>
      <div aria-live="polite">
        <AnimatePresence initial={false}>
          {picked !== null && (
            <motion.div
              data-line={right ? 'green' : 'tomato'}
              className="overflow-hidden bg-line text-line-foreground"
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              transition={springs.gentle}
            >
              <div className="flex items-start gap-4 px-6 py-4">
                <div className="flex-1">
                  <p className="font-display text-lg font-bold">{right ? 'That’s it.' : 'Not quite.'}</p>
                  <p className="mt-0.5 leading-snug [overflow-wrap:anywhere]">
                    <InlineCode>{(picked !== null && notes[picked]) || explanation}</InlineCode>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-display text-sm font-semibold underline-offset-4 hover:underline"
                >
                  <RotateCcw className="h-4 w-4" /> Try again
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const mastery: { concept: string; level: 1 | 2 | 3; line: LineColor }[] = [
  { concept: 'Counting', level: 3, line: 'green' },
  { concept: 'Recursion', level: 2, line: 'sky' },
  { concept: 'Binary search', level: 1, line: 'tomato' },
];
const masteryNames = ['Introduced', 'Practiced', 'Mastered'];

function ProgressDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });

  return (
    <div ref={ref} aria-hidden className="panel p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <p className="text-muted-foreground">Level 3</p>
          <p className="font-display text-5xl font-extrabold leading-none">
            {seen ? <CountUp value={320} from={200} duration={1.2} delay={0.2} /> : 200}
            <span className="ml-2 text-2xl text-muted-foreground">XP</span>
          </p>
        </div>
        <span
          data-line="tomato"
          className="inline-flex items-center gap-1.5 rounded-full bg-line px-3 py-1.5 font-display font-bold text-line-foreground"
        >
          <Flame className="h-4 w-4" strokeWidth={2.75} /> 4 days
        </span>
      </div>
      <div className="mt-4 h-3.5 overflow-hidden rounded-full bg-track">
        <motion.div
          className="h-full origin-left rounded-full bg-line"
          initial={{ scaleX: 0.1 }}
          animate={{ scaleX: seen ? 0.78 : 0.1 }}
          transition={{ duration: 1.2, delay: 0.2, ease: motionTokens.easing.out }}
        />
      </div>

      <ul className="mt-6 space-y-3.5">
        {mastery.map((item, row) => (
          <li key={item.concept} data-line={item.line} className="grid grid-cols-[7rem_1fr] items-center gap-3 sm:grid-cols-[7.5rem_1fr_5rem]">
            <span className="font-display font-semibold">{item.concept}</span>
            <span className="relative flex items-center justify-between">
              <span className="absolute inset-x-1.5 h-1.5 bg-track" />
              <motion.span
                className="absolute inset-x-1.5 h-1.5 origin-left bg-line"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: seen ? (item.level - 1) / 2 : 0 }}
                transition={{ duration: 0.7, delay: 0.5 + row * 0.15, ease: motionTokens.easing.out }}
              />
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={cn(
                    'relative h-4 w-4 rounded-full border-[3px]',
                    n <= item.level ? 'border-line bg-line' : 'border-track bg-card',
                  )}
                />
              ))}
            </span>
            <span className="hidden text-right text-sm text-muted-foreground sm:block">
              {masteryNames[item.level - 1]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
