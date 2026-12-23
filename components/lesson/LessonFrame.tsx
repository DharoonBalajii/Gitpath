import { Check, Clock, FileCode2, Signal, Zap } from 'lucide-react';
import { ContentsLine } from '@/components/line/ContentsLine';
import type { LineColor } from '@/lib/line/colors';
import { InlineCode } from './InlineCode';

export interface LessonHeading {
  title: string;
  description: string;
  moduleTitle?: string;
  difficulty?: string;
  estimatedMinutes?: number;
  xpReward?: number;
}

interface LessonFrameProps {
  heading: LessonHeading;
  /** The colour of this lesson's module */
  line: LineColor;
  /** Where this is in the course, such as "Lesson 3 of 10" */
  position?: string;
  /** Finished on an earlier visit */
  done?: boolean;
  /** The parts of the lesson, in order. Those with `show: false` aren't there. */
  sections: { id: string; label: string; show: boolean }[];
  /** What the list of parts is called, for screen readers */
  contentsLabel?: string;
  children: React.ReactNode;
}

/** What every lesson has around it: its name on a sign, and a list of its parts along a line. */
export function LessonFrame({
  heading, line, position, done = false, sections, contentsLabel = 'In this lesson', children,
}: LessonFrameProps) {
  const shown = sections.filter((section) => section.show).map(({ id, label }) => ({ id, label }));
  return (
    <main data-line={line} className="mx-auto max-w-[1100px] px-5 pb-28 pt-6 sm:px-8 sm:pt-8">
      <Sign heading={heading} position={position} done={done} />

      {/* Where the tutor's panel leaves too little room for both, the contents list goes and the text stays put */}
      <div className="mt-12 ease-out lg:mt-11 lg:grid lg:grid-cols-[13rem_minmax(0,46rem)] lg:justify-between lg:transition-[grid-template-columns] lg:duration-[600ms] max-[1439px]:group-data-[tutor=docked]/tutor:grid-cols-[0rem_minmax(0,46rem)]">
        <div className="hidden transition-[opacity,visibility] duration-300 max-[1439px]:group-data-[tutor=docked]/tutor:invisible max-[1439px]:group-data-[tutor=docked]/tutor:opacity-0 lg:block">
          <ContentsLine sections={shown} label={contentsLabel} lead={48} />
        </div>
        <div className="min-w-0 space-y-16 lg:space-y-20">{children}</div>
      </div>
    </main>
  );
}

/** The lesson's name on a sign in its module's colour. The contents line runs out of the bottom of it. */
function Sign({ heading, position, done }: Pick<LessonFrameProps, 'heading' | 'position'> & { done: boolean }) {
  const { estimatedMinutes, xpReward, difficulty } = heading;
  const facts = [
    { icon: Clock, text: estimatedMinutes ? `${estimatedMinutes} min` : '' },
    { icon: Zap, text: xpReward ? `${xpReward} XP` : '' },
    { icon: Signal, text: difficulty ? difficulty.charAt(0) + difficulty.slice(1).toLowerCase() : '' },
    { icon: Check, text: done ? 'Done' : '' },
  ].filter((fact) => fact.text);

  return (
    <header className="animate-wipe rounded-3xl bg-line px-6 py-8 text-line-foreground sm:px-10 sm:py-11">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-display text-lg font-semibold">
        {heading.moduleTitle && <p>{heading.moduleTitle}</p>}
        {position && <p>{position}</p>}
      </div>
      <h1 className="display-lg slide-line mt-3 max-w-3xl">
        <span style={{ '--delay': '0.35s' } as React.CSSProperties}>{heading.title}</span>
      </h1>
      {heading.description && (
        <p
          className="mt-4 max-w-2xl animate-rise text-lg leading-relaxed"
          style={{ '--delay': '0.5s' } as React.CSSProperties}
        >
          <InlineCode>{heading.description}</InlineCode>
        </p>
      )}
      <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-display font-semibold empty:hidden">
        {facts.map(({ icon: Icon, text }, i) => (
          <li
            key={text}
            className="flex animate-rise items-center gap-2"
            style={{ '--delay': `${0.6 + i * 0.06}s` } as React.CSSProperties}
          >
            <Icon aria-hidden className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.5} /> {text}
          </li>
        ))}
      </ul>
    </header>
  );
}

export function Section({
  id, title, intro, children,
}: {
  id: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="display-md">
        {title}
      </h2>
      {intro && (
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          <InlineCode>{intro}</InlineCode>
        </p>
      )}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Files({ title, files }: { title: string; files: string[] }) {
  return (
    <div className="mt-6 border-t-2 border-border pt-5">
      <h3 className="font-display font-semibold">{title}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {files.map((file) => (
          <li
            key={file}
            className="flex min-w-0 items-center gap-2 rounded-lg bg-muted px-3 py-1.5 font-mono text-[0.8125rem] text-muted-foreground"
          >
            <FileCode2 aria-hidden className="h-4 w-4 shrink-0" />
            <span className="[overflow-wrap:anywhere]">{file}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
