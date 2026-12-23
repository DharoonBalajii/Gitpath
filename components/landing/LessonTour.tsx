'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import { BookOpen, Code2, Flame, HelpCircle, Lightbulb, Network, RotateCcw, Zap } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import { CodeBlock } from '@/components/lesson/CodeBlock';
import { QuizOption, type OptionState } from '@/components/lesson/QuizOption';
import { CountUp } from '@/components/motion/CountUp';
import { LinePath } from '@/components/line/LinePath';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { demoLesson } from '@/lib/demo/demo-lesson';
import type { LineColor } from '@/lib/line/colors';
import type { Point } from '@/lib/line/geometry';
import { motionTokens, springs } from '@/lib/motion-tokens';
import { cn } from '@/lib/utils/cn';
import { isCorrectOption } from '@/lib/utils/quiz';

interface TourStop {
  title: string;
  body: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  line: LineColor;
  Demo: () => React.ReactNode;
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
    title: 'See how the ideas connect',
    body: 'A map links the concepts in the lesson. Tap one to read what it is, why it matters and where else you’ll meet it.',
    icon: Network,
    line: 'orchid',
    Demo: MapDemo,
  },
  {
    title: 'Check it stuck',
    body: 'Short quizzes come with an explanation for every answer. Go on, try this one.',
    icon: HelpCircle,
    line: 'green',
    Demo: QuizDemo,
  },
  {
    title: 'Bank the progress',
    body: 'Lessons and quizzes earn XP, levels and streaks. Your profile follows each concept from introduced to mastered.',
    icon: Zap,
    line: 'yellow',
    Demo: ProgressDemo,
  },
];

/** One lesson from top to bottom. The line fills to wherever you have scrolled. */
export function LessonTour() {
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
            <TourRow key={stop.title} stop={stop} flipped={i % 2 === 1} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function TourRow({ stop, flipped }: { stop: TourStop; flipped: boolean }) {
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
        <Demo />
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
        It checks the request, makes sure the same repo is never imported twice, then hands the slow work to a
        background queue.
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
await enqueueRepositoryImport({ repositoryId });`,
  steps: [
    { lines: [1, 2, 3], note: 'First, look for the repo in the database.' },
    { lines: [4, 5, 6], note: 'Already imported? Return it and stop here.' },
    { lines: [8, 9], note: 'Otherwise save it and queue the slow work.' },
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

const mapCentre: Point = [250, 140];
const mapNodes: { label: string; at: Point; via?: Point; line: LineColor }[] = [
  { label: 'API routes', at: [70, 50], via: [160, 50], line: 'sky' },
  { label: 'Validation', at: [430, 50], via: [340, 50], line: 'tomato' },
  { label: 'Idempotency', at: [70, 230], via: [160, 230], line: 'green' },
  { label: 'Job queue', at: [430, 230], via: [340, 230], line: 'orchid' },
];

function MapDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div ref={ref} aria-hidden className="panel p-3">
      <svg viewBox="0 0 500 290" className={cn('w-full', !seen && 'invisible')}>
        {seen &&
          mapNodes.map((node, i) => (
            <g
              key={node.label}
              className={cn('transition-opacity duration-300', hovered && hovered !== node.label && 'opacity-30')}
            >
              <LinePath
                points={[mapCentre, node.via!, node.at]}
                line={node.line}
                width={9}
                radius={26}
                delay={0.25 + i * 0.12}
                time={0.6}
              />
            </g>
          ))}
        {seen &&
          mapNodes.map((node, i) => (
            <g
              key={node.label}
              data-line={node.line}
              transform={`translate(${node.at[0]} ${node.at[1]})`}
              onMouseEnter={() => setHovered(node.label)}
              onMouseLeave={() => setHovered(null)}
            >
              <g className="animate-pop" style={{ '--delay': `${0.75 + i * 0.12}s` } as React.CSSProperties}>
                <rect x="-62" y="-20" width="124" height="40" rx="20" className="fill-line" />
                <text textAnchor="middle" y="5.5" className="fill-line-foreground font-display text-[16px] font-bold">
                  {node.label}
                </text>
              </g>
            </g>
          ))}
        {seen && (
          <g transform={`translate(${mapCentre[0]} ${mapCentre[1]})`}>
            <g className="animate-pop">
              <circle r="44" className="fill-[hsl(var(--stop))] stroke-foreground" strokeWidth="6" />
              <text textAnchor="middle" y="-2" className="fill-ink font-display text-[15px] font-bold">
                Import
              </text>
              <text textAnchor="middle" y="16" className="fill-ink font-display text-[15px] font-bold">
                endpoint
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}

const sampleQuiz = demoLesson.quizzes[1]!;

function QuizDemo() {
  const [picked, setPicked] = useState<string | null>(null);
  const right = picked !== null && isCorrectOption(picked, sampleQuiz.correctAnswer);

  const stateOf = (option: string): OptionState => {
    if (picked === null) return 'idle';
    if (isCorrectOption(option, sampleQuiz.correctAnswer)) return 'correct';
    return option === picked ? 'wrong' : 'dimmed';
  };

  return (
    <div className="panel overflow-hidden">
      <div className="p-5 sm:p-6">
        <p className="display-sm">Why look for the repo before creating it?</p>
        <div className="mt-4 space-y-2.5">
          {sampleQuiz.options!.map((option, i) => (
            <QuizOption
              key={option}
              number={i + 1}
              state={stateOf(option)}
              celebrate={option === picked}
              onSelect={() => setPicked(option)}
            >
              {option}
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
                  <p className="mt-0.5 leading-snug">
                    If the repo is already there it gets returned, so the expensive work never runs twice.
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
  { concept: 'Validation', level: 3, line: 'green' },
  { concept: 'Job queues', level: 2, line: 'sky' },
  { concept: 'Idempotency', level: 1, line: 'tomato' },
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
          <li key={item.concept} data-line={item.line} className="grid grid-cols-[6rem_1fr] items-center gap-3 sm:grid-cols-[6.5rem_1fr_5rem]">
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
