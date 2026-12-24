import Link from 'next/link';
import { Check, Play, Trophy } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import { LinePath } from '@/components/line/LinePath';
import { moduleLine, type LineColor } from '@/lib/line/colors';
import { fractionAlong, roundedPath } from '@/lib/line/geometry';
import { layoutRoute, type RouteLayout } from '@/lib/line/route-layout';
import { cn } from '@/lib/utils/cn';

export interface MapLesson {
  id: string;
  title: string;
  difficulty: string;
  estimatedMinutes: number;
  xpReward: number;
  done: boolean;
}

export interface MapModule {
  id: string;
  title: string;
  description: string;
  lessons: MapLesson[];
}

const LINE_WIDTH = 14;
const RADIUS = 34;

/** Tablets and up: the trunk runs down the middle and modules fork to alternate sides. */
const WIDE = { width: 680, trunk: 340, lane: 104, cell: 112, lead: 8, gap: 36, top: 30 };
/** Phones: the trunk runs down the left edge and everything forks right. */
const NARROW = { width: 120, trunk: 20, lane: 44, cell: 98, lead: 112, gap: 18, top: 30 };

/** Room under the last module for the finish */
const FINISH = 170;

/**
 * A course as a branch map. Each module forks off the trunk, carries its
 * lessons, and merges back. Lines are solid as far as you've got, hollow after.
 */
export function CourseMap({
  courseId,
  modules,
  nextId,
  started,
  totalXp,
}: {
  courseId: string;
  /** Leave out modules with no lessons, or colours won't match the other pages */
  modules: MapModule[];
  /** The next lesson to take, or undefined when everything is done */
  nextId?: string;
  started: boolean;
  totalXp: number;
}) {
  const lessons = modules.flatMap((m) => m.lessons);
  const nextIndex = lessons.findIndex((l) => l.id === nextId);
  const reached = nextIndex === -1 ? lessons.length : nextIndex;
  const finished = reached === lessons.length;

  const layout = (options: typeof WIDE, lane: (m: number) => -1 | 1) =>
    layoutRoute(
      modules.map((m, i) => ({ lane: lane(i), stops: m.lessons.length })),
      { ...options, axis: 'y', start: [options.trunk, options.top] },
    );
  const wide = layout(WIDE, (m) => (m % 2 === 0 ? -1 : 1));
  const narrow = layout(NARROW, () => 1);

  let stop = 0;

  return (
    <div
      className="relative mx-auto h-[var(--h)] w-full md:h-[var(--wh)] md:w-[680px]"
      style={{ '--h': `${narrow.end + FINISH}px`, '--wh': `${wide.end + FINISH}px` } as React.CSSProperties}
    >
      <MapLines layout={narrow} options={NARROW} reached={reached} className="md:hidden" />
      <MapLines layout={wide} options={WIDE} reached={reached} className="hidden md:block" />

      <ol>
        {modules.map((module, m) => {
          const onLeft = wide.branches[m]!.lane === -1;
          const doneHere = module.lessons.filter((l) => l.done).length;
          return (
            <li key={module.id} data-line={moduleLine(m)}>
              {/* The sign for this branch, on the far side of the trunk when there's room */}
              <div
                className={cn(
                  'absolute left-[104px] right-0 top-[var(--y)] md:top-[var(--wy)] md:w-[290px]',
                  onLeft ? 'md:left-[380px] md:right-auto' : 'md:left-auto md:right-[380px] md:text-right',
                )}
                style={
                  {
                    '--y': `${narrow.branches[m]!.points[1]![1] - 26}px`,
                    '--wy': `${wide.branches[m]!.points[1]![1] - 14}px`,
                  } as React.CSSProperties
                }
              >
                <Reveal y={14}>
                  <h2 className="font-display text-xl font-bold leading-tight text-line sm:text-2xl">{module.title}</h2>
                  <p className="mt-1.5 line-clamp-2 leading-snug text-muted-foreground md:line-clamp-4 md:leading-relaxed">
                    {module.description}
                  </p>
                  <p className="mt-2 hidden text-sm font-medium md:block">
                    {doneHere} of {module.lessons.length} done
                  </p>
                </Reveal>
              </div>

              <ol>
                {module.lessons.map((lesson) => {
                  const index = stop++;
                  const at = narrow.stops[index]!.at;
                  const wideAt = wide.stops[index]!.at;
                  return (
                    <li
                      key={lesson.id}
                      className="absolute left-[var(--x)] top-[var(--y)] md:left-[var(--wx)] md:top-[var(--wy)]"
                      style={
                        {
                          '--x': `${at[0]}px`,
                          '--y': `${at[1]}px`,
                          '--wx': `${wideAt[0]}px`,
                          '--wy': `${wideAt[1]}px`,
                        } as React.CSSProperties
                      }
                    >
                      <LessonStop
                        href={`/learn/${courseId}/lesson/${lesson.id}`}
                        lesson={lesson}
                        number={index + 1}
                        here={lesson.id === nextId}
                        started={started}
                        labelLeft={onLeft}
                      />
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>

      <Finish finished={finished} totalXp={totalXp} narrowTop={narrow.end + 84} wideTop={wide.end + 84} />
    </div>
  );
}

function LessonStop({
  href,
  lesson,
  number,
  here,
  started,
  labelLeft,
}: {
  href: string;
  lesson: MapLesson;
  number: number;
  here: boolean;
  started: boolean;
  /** Put the label to the left of the coin on wide screens */
  labelLeft: boolean;
}) {
  return (
    <Reveal y={10} className={cn('absolute -left-[30px] -top-[30px]', labelLeft && 'md:left-auto md:-right-[30px]')}>
      <Link
        href={href}
        className={cn(
          'group flex h-[60px] w-[calc(100vw-5.5rem)] max-w-[26rem] items-center gap-4 rounded-full md:w-[260px]',
          labelLeft && 'md:flex-row-reverse md:text-right',
        )}
      >
        <span className="relative shrink-0" data-line={here ? 'yellow' : undefined}>
          {here && (
            <>
              <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-line" />
              <span className="absolute bottom-full left-1/2 z-10 mb-3.5 w-max -translate-x-1/2">
                <span className="block animate-bob rounded-full bg-line px-3 py-1.5 font-display text-sm font-bold leading-none text-line-foreground">
                  {started ? 'You are here' : 'Start here'}
                </span>
              </span>
            </>
          )}
          <span className={cn('coin relative h-[60px] w-[60px]', !lesson.done && !here && 'coin-idle')}>
            {lesson.done ? (
              <Check className="h-7 w-7" strokeWidth={3.5} />
            ) : here ? (
              <Play className="ml-0.5 h-6 w-6 fill-current" strokeWidth={2.5} />
            ) : (
              <span className="font-display text-xl font-extrabold">{number}</span>
            )}
          </span>
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 font-display text-lg font-semibold leading-tight decoration-2 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline md:line-clamp-3">
            {lesson.title}
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            {lesson.done ? 'Done' : `${capitalise(lesson.difficulty)}, ${lesson.estimatedMinutes} min`}, {lesson.xpReward}{' '}
            XP
          </span>
        </span>
      </Link>
    </Reveal>
  );
}

function Finish({
  finished,
  totalXp,
  narrowTop,
  wideTop,
}: {
  finished: boolean;
  totalXp: number;
  narrowTop: number;
  wideTop: number;
}) {
  return (
    <div
      data-line="yellow"
      className="absolute left-[20px] top-[var(--y)] md:left-[340px] md:top-[var(--wy)]"
      style={{ '--y': `${narrowTop}px`, '--wy': `${wideTop}px` } as React.CSSProperties}
    >
      {/* Centred on the trunk, except on phones where there's no room to the left of it */}
      <div className="absolute -top-10 left-[-20px] flex w-[calc(100vw-2.5rem)] max-w-xs items-center gap-4 md:-left-10 md:w-[17rem]">
        <span className={cn('coin h-20 w-20 shrink-0', !finished && 'coin-idle')}>
          <Trophy className="h-9 w-9" strokeWidth={2.25} />
        </span>
        <span>
          <span className="block font-display text-xl font-bold leading-tight">
            {finished ? 'Course complete' : 'The finish'}
          </span>
          <span className="text-muted-foreground">{totalXp} XP for the whole course</span>
        </span>
      </div>
    </div>
  );
}

function MapLines({
  layout,
  options,
  reached,
  className,
}: {
  layout: RouteLayout;
  options: typeof WIDE;
  /** Index of the stop you're at, or the number of stops when finished */
  reached: number;
  className: string;
}) {
  const { trunk, width, top } = options;
  const height = layout.end + 84;
  const here = layout.stops[reached];
  const endY = here ? here.at[1] : height;
  const trunkEnd = here ? layout.branches[here.module]!.points[0]![1] : height;

  const ahead: { d: string; line: LineColor }[] = [
    { d: `M${trunk} ${top}V${height}`, line: 'yellow' },
    ...layout.branches.map((branch) => ({
      d: roundedPath(branch.points, RADIUS),
      line: moduleLine(branch.module),
    })),
  ];

  // One steady run from the top to where you are, however long the course is
  const total = Math.min(2.6, 0.7 + endY / 1100);
  const timeAt = (y: number) => 0.2 + ((y - top) / (endY - top)) * total;

  return (
    <svg
      aria-hidden
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('absolute left-0 top-0 overflow-visible', className)}
      fill="none"
      strokeWidth={LINE_WIDTH}
    >
      {/* The way ahead is hollow, like planned track on a transit map. All the
          outsides are drawn before the insides so the junctions stay open. */}
      <g>
        {ahead.map(({ d, line }) => (
          <path key={d} data-line={line} d={d} className="stroke-line" />
        ))}
        {ahead.map(({ d }) => (
          <path key={d} d={d} className="stroke-background" strokeWidth={LINE_WIDTH - 6} />
        ))}
      </g>

      {/* The way you've come */}
      {layout.branches.map((branch) => {
        if (here && branch.module > here.module) return null;
        const start = branch.points[0]![1];
        const current = here?.module === branch.module;
        const end = current ? endY : branch.points[branch.points.length - 1]![1];
        return (
          <path
            key={branch.module}
            data-line={moduleLine(branch.module)}
            d={roundedPath(branch.points, RADIUS)}
            pathLength={1}
            className="draw-part stroke-line"
            style={
              {
                '--part': current ? fractionAlong(branch.points, here.at, RADIUS) : 1,
                '--delay': `${timeAt(start)}s`,
                '--draw-time': `${timeAt(end) - timeAt(start)}s`,
              } as React.CSSProperties
            }
          />
        );
      })}
      <LinePath
        points={[[trunk, top], [trunk, trunkEnd]]}
        line="yellow"
        width={LINE_WIDTH}
        delay={0.2}
        time={timeAt(trunkEnd) - 0.2}
        linear
      />

      <circle
        cx={trunk}
        cy={top}
        r={11}
        className="fill-[hsl(var(--stop))] stroke-[hsl(var(--stop-ring))]"
        strokeWidth={4}
      />
    </svg>
  );
}

const capitalise = (word: string) => word.charAt(0) + word.slice(1).toLowerCase();
