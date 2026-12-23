'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { Check, Github, Loader2 } from 'lucide-react';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { cn } from '@/lib/utils/cn';
import { motionTokens, springs } from '@/lib/motion-tokens';
import type { LineColor } from '@/lib/line/colors';
import type { Point } from '@/lib/line/geometry';
import { LinePath } from '@/components/line/LinePath';
import { CountUp } from '@/components/motion/CountUp';
import { Reveal } from '@/components/Reveal';

const STEP_MS = 6500;

const steps: { title: string; body: string; line: LineColor; Scene: () => React.ReactNode }[] = [
  {
    title: 'Paste a GitHub link',
    body: 'Any public repo works. Gitpath fetches the files for you, so there is nothing to clone or configure.',
    line: 'tomato',
    Scene: PasteScene,
  },
  {
    title: 'Gitpath reads the code',
    body: 'It works out which files depend on which, and picks the functions where the real thinking happens. The AI only starts writing after that.',
    line: 'sky',
    Scene: ReadScene,
  },
  {
    title: 'Follow the route',
    body: 'Lessons come in an order where each one builds on the last. Finish a stop, earn XP, move to the next.',
    line: 'green',
    Scene: FollowScene,
  },
];

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  /** Once you've picked a step it stops moving on by itself */
  const [picked, setPicked] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.35 });
  const reduceMotion = useReducedMotion();
  const playing = inView && !paused && !picked && !reduceMotion;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setActive((i) => (i + 1) % steps.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, active]);

  const current = steps[active]!;

  return (
    <section id="how" className="px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-[1176px]">
        <Reveal>
          <h2 className="display-lg">Three steps, no setup.</h2>
        </Reveal>

        <div
          ref={ref}
          className="mt-12 grid items-center gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <ol>
            {steps.map((step, i) => {
              const isActive = i === active;
              const isLast = i === steps.length - 1;
              return (
                <li key={step.title} data-line={step.line} className="relative">
                  {!isLast && (
                    <span aria-hidden className="absolute bottom-0 left-[22px] top-6 w-2.5 bg-track">
                      {i <= active && (
                        <span
                          key={`${active}-${playing}`}
                          className={cn('block h-full w-full bg-line', isActive && playing && 'grow-y')}
                          style={
                            {
                              '--draw-time': `${STEP_MS / 1000}s`,
                              animationTimingFunction: 'linear',
                              transform: isActive && !playing ? 'scaleY(0)' : undefined,
                            } as React.CSSProperties
                          }
                        />
                      )}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-expanded={isActive}
                    onClick={() => {
                      setActive(i);
                      setPicked(true);
                    }}
                    className="group relative flex w-full gap-5 rounded-2xl pb-8 text-left"
                  >
                    <span
                      className={cn(
                        'coin h-[54px] w-[54px] shrink-0 font-display text-xl font-extrabold',
                        i > active && 'coin-idle',
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 pt-3">
                      <span
                        className={cn(
                          'display-sm block transition-colors',
                          !isActive && 'text-muted-foreground group-hover:text-foreground',
                        )}
                      >
                        {step.title}
                      </span>
                      <span
                        className={cn(
                          'grid transition-[grid-template-rows,opacity] duration-500 ease-out',
                          isActive ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                        )}
                      >
                        <span className="overflow-hidden">
                          <span className="block pt-2 leading-relaxed text-muted-foreground">{step.body}</span>
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div
            aria-hidden
            data-line={current.line}
            className="panel relative h-[24rem] overflow-hidden sm:h-[26rem]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active}
                className="absolute inset-0"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.out }}
              >
                <current.Scene />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Scenes ─────────────────────────────────────────────────────────────── */

const SAMPLE_URL = 'github.com/expressjs/express';

function PasteScene() {
  const reduceMotion = useReducedMotion();
  const [count, setCount] = useState(0);
  const typed = reduceMotion ? SAMPLE_URL.length : count;
  const done = typed >= SAMPLE_URL.length;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setCount((n) => n + 1), typed === 0 ? 350 : 42);
    return () => clearTimeout(timer);
  }, [typed, done]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-7 p-6 sm:p-10">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border-2 border-input bg-background p-2.5 pl-4">
        <Github className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-mono text-sm sm:text-base">
          {SAMPLE_URL.slice(0, typed)}
          <span className={cn('ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-line', !done && 'animate-pulse')} />
        </span>
        <motion.span
          className="rounded-xl bg-primary px-4 py-2.5 font-display text-sm font-bold text-primary-foreground"
          animate={done ? { scale: [1, 0.9, 1] } : { scale: 1 }}
          transition={{ delay: 0.35, duration: 0.3 }}
        >
          Import
        </motion.span>
      </div>

      <div className="h-28 w-full max-w-md">
        <AnimatePresence>
          {done && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 0.75, ...springs.gentle }}
            >
              <div className="flex items-center gap-2 font-display font-semibold">
                <Loader2 className="h-4 w-4 animate-spin text-line" /> Fetching files
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-track">
                <motion.div
                  className="h-full origin-left rounded-full bg-line"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: 1, duration: 2.6, ease: motionTokens.easing.inOut }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Which Express files require which, as they do in the real repo. */
const graphNodes: { file: string; at: Point; label?: 'end' | 'start' | 'above' }[] = [
  { file: 'index.js', at: [70, 180] },
  // Lines fan out to the right of express.js and into utils.js from the left,
  // so their names sit on the clear side
  { file: 'express.js', at: [210, 180], label: 'end' },
  { file: 'application.js', at: [385, 70], label: 'above' },
  { file: 'request.js', at: [385, 180] },
  { file: 'response.js', at: [385, 290] },
  { file: 'view.js', at: [550, 70] },
  { file: 'utils.js', at: [530, 180], label: 'start' },
];
const graphEdges: { points: Point[]; line: LineColor; delay: number }[] = [
  { points: [[70, 180], [210, 180]], line: 'yellow', delay: 0.3 },
  { points: [[210, 180], [385, 180]], line: 'sky', delay: 0.8 },
  { points: [[210, 180], [320, 70], [385, 70]], line: 'tomato', delay: 0.8 },
  { points: [[210, 180], [320, 290], [385, 290]], line: 'sky', delay: 0.8 },
  { points: [[385, 70], [550, 70]], line: 'tomato', delay: 1.4 },
  { points: [[385, 70], [420, 70], [530, 180]], line: 'tomato', delay: 1.4 },
  { points: [[385, 290], [420, 290], [530, 180]], line: 'sky', delay: 1.4 },
];

function ReadScene() {
  return (
    <svg viewBox="0 0 620 360" className="h-full w-full p-3">
      {graphEdges.map((edge, i) => (
        <LinePath key={i} points={edge.points} line={edge.line} width={8} radius={24} delay={edge.delay} time={0.55} />
      ))}
      {graphNodes.map((node, i) => {
        const delay = 0.2 + (node.at[0] / 620) * 1.7 + (i % 3) * 0.08;
        return (
          <g key={node.file} transform={`translate(${node.at[0]} ${node.at[1]})`}>
            <g className="animate-pop" style={{ '--delay': `${delay}s` } as React.CSSProperties}>
              <circle r="11" className="fill-[hsl(var(--stop))] stroke-[hsl(var(--stop-ring))]" strokeWidth="4" />
              <text
                x={node.label === 'end' ? 8 : node.label === 'start' ? 20 : 0}
                y={node.label === 'start' ? 5 : node.label ? -22 : 34}
                textAnchor={node.label === 'end' || node.label === 'start' ? node.label : 'middle'}
                className="fill-foreground font-mono text-[14px] [paint-order:stroke] [stroke:hsl(var(--card))] [stroke-width:5px]"
              >
                {node.file}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

const followLessons = ['How an app is made', 'What app.use really does', 'Reading a request', 'Sending a response'];
const FOLLOW_ROW = 62;

function FollowScene() {
  const reduceMotion = useReducedMotion();
  const [count, setCount] = useState(0);
  const done = reduceMotion ? 2 : count;

  useEffect(() => {
    if (reduceMotion || done >= 3) return;
    const timer = setTimeout(() => setCount((n) => n + 1), 1300);
    return () => clearTimeout(timer);
  }, [done, reduceMotion]);

  return (
    <div className="flex h-full items-center justify-center gap-6 p-6 sm:gap-14 sm:p-10">
      <div className="relative">
        <span className="absolute left-[17px] top-5 w-2.5 bg-track" style={{ height: FOLLOW_ROW * 3 }} />
        <motion.span
          className="absolute left-[17px] top-5 w-2.5 origin-top bg-line"
          style={{ height: FOLLOW_ROW * 3 }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: done / 3 }}
          transition={{ duration: 0.8, ease: motionTokens.easing.inOut }}
        />
        {followLessons.map((lesson, i) => (
          <div key={lesson} className="relative flex items-center gap-4" style={{ height: FOLLOW_ROW }}>
            <span
              className={cn(
                'grid h-11 w-11 place-items-center rounded-full border-4 border-line transition-colors duration-300',
                i < done ? 'bg-line text-line-foreground' : 'bg-card text-line',
              )}
            >
              {i < done && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={springs.bouncy}>
                  <Check className="h-5 w-5" strokeWidth={4} />
                </motion.span>
              )}
            </span>
            <span
              className={cn(
                'whitespace-nowrap font-display text-base font-semibold transition-colors sm:text-lg',
                i > done && 'text-muted-foreground',
              )}
            >
              {lesson}
            </span>
          </div>
        ))}
      </div>
      <div className="hidden w-32 text-center sm:block">
        <div className="font-display text-6xl font-extrabold leading-none text-line">
          <CountUp key={done} from={Math.max(0, done - 1) * 60} value={done * 60} duration={0.7} />
        </div>
        <div className="mt-1 font-display text-lg font-semibold text-muted-foreground">XP earned</div>
      </div>
    </div>
  );
}

