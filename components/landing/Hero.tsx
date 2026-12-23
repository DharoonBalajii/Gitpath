'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { ArrowRight, FileCode2 } from 'lucide-react';
import { useReducedMotion } from '@/components/motion/use-reduced-motion';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { motionTokens, springs } from '@/lib/motion-tokens';
import type { LineColor } from '@/lib/line/colors';
import { RouteMap, horizontalGeometry, verticalGeometry } from './RouteMap';
import { sampleRoutes, type SampleRoute } from './sample-routes';

/** Seconds before the map starts drawing on first load, once the trunk has come down the page */
const FIRST_DRAW = 0.75;
const HOLD_MS = 2600;
/** Stops the vertical (phone) map shows before the line carries on down the page */
const PHONE_MODULES = 2;

export function Hero() {
  const [route, setRoute] = useState<SampleRoute>(sampleRoutes[0]);
  const [switched, setSwitched] = useState(false);
  const [step, setStep] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  /** How much of the wide map is in the window. Null while the phone map is showing. */
  const [reach, setReach] = useState<number | null>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const inView = useInView(mapRef);
  const reduceMotion = useReducedMotion();

  const wide = useMemo(() => horizontalGeometry(route.modules), [route]);
  const phoneModules = useMemo(() => route.modules.slice(0, PHONE_MODULES), [route]);
  const tall = useMemo(() => verticalGeometry(phoneModules), [phoneModules]);

  // The wide map runs off the right edge of the window, and the marker only visits
  // stops you can see. The phone map always fits.
  useEffect(() => {
    const measure = () => {
      const isWide = window.matchMedia('(min-width: 1024px)').matches;
      const left = mapRef.current?.getBoundingClientRect().left ?? 0;
      setReach(isWide ? document.documentElement.clientWidth - left : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const visibleStops =
    reach === null ? tall.stops.length : wide.stops.filter((s) => s.at[0] < reach - 64).length;

  useEffect(() => {
    if (!inView || reduceMotion || hovered !== null || visibleStops < 2) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % visibleStops), HOLD_MS);
    return () => clearInterval(timer);
  }, [inView, reduceMotion, hovered, visibleStops, route]);

  const active = hovered ?? Math.min(step, visibleStops - 1);
  const drawDelay = switched ? 0 : FIRST_DRAW;

  const files = useMemo(() => listFiles(route), [route]);
  const activeStop = wide.stops[active];
  const activeFile = activeStop
    ? route.modules[activeStop.module]?.lessons[activeStop.index]?.file
    : undefined;

  function choose(next: SampleRoute) {
    if (next.id === route.id) return;
    setRoute(next);
    setSwitched(true);
    setStep(0);
    setHovered(null);
  }

  return (
    <section className="relative overflow-x-clip">
      <div className="relative mx-auto max-w-[1240px] px-5 sm:px-8">
        {/* Trunk: comes down from the logo, past the headline, and on into the map */}
        <div
          aria-hidden
          className="grow-y absolute -top-6 bottom-0 left-[22px] w-3 bg-line sm:left-[34px] lg:bottom-[348px]"
          style={{ '--draw-time': `${FIRST_DRAW + 0.05}s` } as React.CSSProperties}
        />

        <div className="relative grid gap-12 pl-10 pt-12 sm:pl-14 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center lg:gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14 xl:pt-10">
          <div>
            <div className="relative">
              <TrunkStop className="top-[0.42em]" delay={0.25} />
              <h1 className="display-xl">
                <span className="slide-line" style={{ '--delay': '0.12s' } as React.CSSProperties}>
                  <span>Every repo has</span>
                </span>
                <span className="slide-line" style={{ '--delay': '0.2s' } as React.CSSProperties}>
                  <span>a path through it.</span>
                </span>
              </h1>
            </div>

            <p
              className="mt-6 max-w-[34rem] animate-rise text-lg leading-relaxed text-muted-foreground sm:text-xl sm:leading-relaxed"
              style={{ '--delay': '0.34s' } as React.CSSProperties}
            >
              AI can write your code. Gitpath helps you understand it: paste a repo or a single
              function, watch the logic run step by step, and get quizzed until it sticks.
            </p>

            <div
              className="relative mt-8 flex animate-rise flex-wrap items-center gap-x-3 gap-y-4"
              style={{ '--delay': '0.44s' } as React.CSSProperties}
            >
              <TrunkStop className="top-1/2" delay={0.6} />
              <Button size="lg" asChild>
                <Link href="/login">
                  Start learning free <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/demo/lesson">Try the demo lesson</Link>
              </Button>
            </div>
            <p
              className="mt-5 animate-rise text-sm text-muted-foreground"
              style={{ '--delay': '0.52s' } as React.CSSProperties}
            >
              Sign in with GitHub. No card, nothing to install.
            </p>
          </div>

          <RepoPanel route={route} files={files} activeFile={activeFile} onChoose={choose} />
        </div>

        {/* The map */}
        <div ref={mapRef} className="relative mt-10 sm:mt-12 lg:mt-6">
          <div className="hidden lg:block" style={{ height: wide.height }}>
            <RouteMap
              key={route.id}
              route={route}
              geometry={wide}
              axis="x"
              active={active}
              onHover={setHovered}
              drawDelay={drawDelay}
            />
          </div>
          <div className="lg:hidden">
            <RouteMap
              key={route.id}
              route={route}
              geometry={tall}
              axis="y"
              active={active % tall.stops.length}
              onHover={setHovered}
              drawDelay={drawDelay}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/** A stop on the trunk level with a piece of hero text. */
function TrunkStop({ className, delay }: { className?: string; delay: number }) {
  return (
    <span
      aria-hidden
      className={cn('absolute -left-[42px] h-5 w-5 -translate-y-1/2 sm:-left-[58px]', className)}
    >
      <span
        className="stop-dot block h-full w-full animate-pop"
        style={{ '--delay': `${delay}s` } as React.CSSProperties}
      />
    </span>
  );
}

interface RepoFile {
  path: string;
  line: LineColor;
}

/** Each file once, in lesson order, coloured by the first module that uses it. */
function listFiles(route: SampleRoute): RepoFile[] {
  const seen = new Map<string, RepoFile>();
  for (const { line, lessons } of route.modules) {
    for (const { file } of lessons) {
      if (!seen.has(file)) seen.set(file, { path: file, line });
    }
  }
  return [...seen.values()];
}

/** The repo going in. Its files light up as the marker reaches the lessons made from them. */
function RepoPanel({
  route,
  files,
  activeFile,
  onChoose,
}: {
  route: SampleRoute;
  files: RepoFile[];
  activeFile: string | undefined;
  onChoose: (route: SampleRoute) => void;
}) {
  return (
    <div
      className="panel relative animate-rise overflow-hidden"
      style={{ '--delay': '0.4s' } as React.CSSProperties}
    >
      <div className="border-b-2 border-border p-2.5">
        <p className="px-2 pb-2 pt-1 text-sm text-muted-foreground" id="sample-label">
          Pick a repo to see its route
        </p>
        <div role="group" aria-labelledby="sample-label" className="isolate flex gap-1">
          {sampleRoutes.map((option) => {
            const selected = option.id === route.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChoose(option)}
                className={cn(
                  'relative flex-1 rounded-lg px-2 py-2 font-display text-[0.9375rem] font-semibold transition-colors',
                  selected ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="sample-repo"
                    className="absolute inset-0 -z-10 rounded-lg bg-primary"
                    transition={springs.snappy}
                  />
                )}
                {option.id}
              </button>
            );
          })}
        </div>
      </div>

      <div className="hidden h-[19.5rem] p-3 lg:block">
        <AnimatePresence mode="wait" initial={false}>
          <motion.ul
            key={route.id}
            className="isolate"
            aria-label={`Files in ${route.repo}`}
            initial="hidden"
            animate="shown"
            exit="gone"
            variants={{
              shown: { transition: { staggerChildren: 0.035 } },
              gone: { transition: { staggerChildren: 0.015 } },
            }}
          >
            {files.map((file) => {
              const isActive = file.path === activeFile;
              return (
                <motion.li
                  key={file.path}
                  data-line={file.line}
                  variants={{
                    hidden: { opacity: 0, x: -motionTokens.distance.md },
                    shown: { opacity: 1, x: 0 },
                    gone: { opacity: 0, x: motionTokens.distance.md },
                  }}
                  transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.out }}
                  className={cn(
                    'relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 font-mono text-[0.8125rem] transition-colors duration-300',
                    isActive ? 'text-line-foreground' : 'text-muted-foreground',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="active-file"
                      className="absolute inset-0 -z-10 rounded-lg bg-line"
                      transition={springs.gentle}
                    />
                  )}
                  <FileCode2 className={cn('h-4 w-4 shrink-0', !isActive && 'text-line')} />
                  <span className="truncate">{file.path}</span>
                </motion.li>
              );
            })}
          </motion.ul>
        </AnimatePresence>
      </div>
    </div>
  );
}
