'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, PencilLine, Play, RotateCcw } from 'lucide-react';
import { CodeBlock } from '@/components/lesson/CodeBlock';
import { InlineCode } from '@/components/lesson/InlineCode';
import { Button } from '@/components/ui/button';
import { describeEnd, describeStep, framesAt, type Frame } from '@/lib/logic/follow';
import type { LogicRun } from '@/lib/logic/questions';
import type { SampleRun } from '@/lib/logic/types';
import { cn } from '@/lib/utils/cn';
import { usePlayer } from './player-context';

/** How long each step stays when it plays by itself */
const PACE_MS = 1100;
/** The place of someone's own call, next to those of the samples */
const OWN = -1;

/** Code that runs one step at a time, with what's in every variable. */
export function TracePlayer({ run, filename }: { run: LogicRun; filename: string }) {
  const [chosen, setChosen] = useState(0);
  const [own, setOwn] = useState<SampleRun | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const sample = chosen === OWN ? own : run.samples[chosen];
  const steps = sample?.trace.steps ?? [];
  const last = steps.length - 1;
  const step = steps[index];
  const end = sample && index === last ? describeEnd(sample.trace) : null;

  const choose = (which: number) => {
    setChosen(which);
    setIndex(0);
    setPlaying(false);
  };
  const go = (to: number) => {
    setPlaying(false);
    setIndex(Math.min(last, Math.max(0, to)));
  };

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex(index + 1), PACE_MS);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  const wanted = usePlayer()?.wanted;
  useEffect(() => {
    if (!wanted) return;
    setPlaying(false);
    setChosen(wanted.sample);
    setIndex(wanted.step);
    ref.current?.scrollIntoView({ block: 'start' });
    ref.current?.focus({ preventScroll: true });
  }, [wanted]);

  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Step through the code" className="panel scroll-mt-24 overflow-hidden outline-none">
      <div className="p-5 sm:p-6">
        <div role="group" aria-label="What to run" className="flex flex-wrap gap-2">
          {run.samples.map(({ label, call }, i) => (
            <Choice key={call} selected={chosen === i} onSelect={() => choose(i)}>
              {label || `Example ${i + 1}`}
            </Choice>
          ))}
          <Choice selected={chosen === OWN} onSelect={() => choose(OWN)}>
            <PencilLine aria-hidden className="h-4 w-4" /> Your own
          </Choice>
        </div>
        {chosen === OWN ? (
          <OwnCall
            run={run}
            start={own?.call ?? run.samples[0]?.call ?? ''}
            onRun={(made) => {
              setOwn(made);
              setIndex(0);
            }}
          />
        ) : (
          <pre className="mt-4 whitespace-pre-wrap font-mono text-sm leading-relaxed [overflow-wrap:anywhere]">{sample?.call}</pre>
        )}
      </div>

      <CodeBlock
        code={run.code}
        language={run.language}
        filename={filename}
        highlight={step ? [step.line] : []}
        maxLines={18}
        className="rounded-none border-x-0"
      />

      {sample && step ? (
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={0}
              max={last}
              value={index}
              onChange={(event) => go(Number(event.target.value))}
              aria-label="Step"
              aria-valuetext={`Step ${index + 1} of ${steps.length}: ${describeStep(sample.trace, step).replaceAll('`', '')}`}
              className="line-slider min-w-0 flex-1"
              style={{ '--reach': last > 0 ? index / last : 1 } as React.CSSProperties}
            />
            <span className="shrink-0 font-display text-sm font-semibold tabular-nums text-muted-foreground">
              {index + 1} of {steps.length}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button type="button" onClick={() => go(index + 1)} disabled={index === last}>
              Next step <ArrowRight />
            </Button>
            <Button type="button" variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
              <ArrowLeft /> Back
            </Button>
            {index === last ? (
              <Button type="button" variant="ghost" onClick={() => go(0)}>
                <RotateCcw /> Start over
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setPlaying(!playing)}>
                {playing ? <Pause /> : <Play />} {playing ? 'Pause' : 'Play'}
              </Button>
            )}
          </div>

          {/* As tall as two lines, so that the variables below stay where they are */}
          <p className="mt-5 min-h-[3.4rem] text-[1.0625rem] leading-relaxed" aria-live={playing ? 'off' : 'polite'}>
            <InlineCode>{describeStep(sample.trace, step)}</InlineCode>
            {index === last && sample.trace.outcome.kind === 'stopped' && ` ${sample.trace.outcome.text}.`}
            {index === last && sample.trace.truncated && ' It goes on after this, but that’s too much to follow.'}
            {end && <> <InlineCode>{end}</InlineCode></>}
          </p>
          <Variables frames={framesAt(sample.trace, index)} />
        </div>
      ) : null}
    </div>
  );
}

function Choice({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-left font-display text-sm font-semibold leading-tight transition-colors',
        selected ? 'border-line bg-line text-line-foreground' : 'border-border hover:border-line',
      )}
    >
      {children}
    </button>
  );
}

/** The variables of the function that's running. When it was called by another one, that one's name too. */
function Variables({ frames }: { frames: Frame[] }) {
  const inner = frames.at(-1);
  if (!inner) return null;
  const around = frames.slice(0, -1);
  // A small function such as `x => x > 2` makes little sense without what's around it
  const isSmall = inner.name.includes('=>') && around.length > 0;
  const shown = isSmall ? [around.at(-1)!, inner] : [inner];
  const waiting = isSmall ? around.slice(0, -1) : around;

  return (
    <div className="mt-2 space-y-4">
      {waiting.length > 0 && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Waiting for this to finish: {waiting.map((frame, i) => (
            <span key={i}>
              {i > 0 && ', '}
              <code className="font-mono">{frame.name}</code>
            </span>
          ))}
        </p>
      )}
      {shown.map((frame, i) => (
        <div key={i}>
          <h4 className="font-mono text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">{frame.name}</h4>
          {frame.vars.length > 0 ? (
            <dl className="mt-2 divide-y-2 divide-border overflow-hidden rounded-xl border-2 border-border font-mono text-sm">
              {frame.vars.map(({ name, value, isNew }) => (
                <div
                  key={name}
                  className={cn(
                    'grid grid-cols-[minmax(4.5rem,9rem)_minmax(0,1fr)] gap-3 border-l-4 px-3 py-2 transition-colors duration-300',
                    isNew ? 'border-line bg-line/15' : 'border-transparent',
                  )}
                >
                  <dt className="truncate font-semibold" title={name}>
                    {name}
                  </dt>
                  <dd className="[overflow-wrap:anywhere]">
                    {value}
                    {isNew && <span className="sr-only"> (just changed)</span>}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No variables yet.</p>
          )}
        </div>
      ))}
    </div>
  );
}

function OwnCall({ run, start, onRun }: { run: LogicRun; start: string; onRun: (sample: SampleRun | null) => void }) {
  const [call, setCall] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!call.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      // A small JavaScript engine of its own, so what's typed here can't touch the page.
      // It's half a megabyte, so it only comes along when someone wants it.
      const sandbox = await import('@/lib/logic/run/sandbox');
      const trace = await sandbox.run(run.probed, call.trim());
      const { kind, text } = trace.outcome;
      onRun(trace.steps.length ? { call: call.trim(), label: '', trace } : null);
      if (!trace.steps.length) setProblem(kind === 'value' ? `That didn’t call the function. Write it like this: ${start}` : text);
    } catch (error) {
      console.error(error);
      onRun(null);
      setProblem('The code couldn’t be started. Reload the page and try again.');
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="mt-4">
      <label htmlFor={id} className="font-display font-semibold">
        Change the values, then run it
      </label>
      <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-start">
        <textarea
          id={id}
          value={call}
          onChange={(event) => setCall(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) void submit(event);
          }}
          rows={Math.min(8, call.split('\n').length)}
          spellCheck={false}
          autoCapitalize="off"
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem ? true : undefined}
          className="min-h-11 w-full min-w-0 flex-1 rounded-xl border-2 border-input bg-background px-3.5 py-2.5 font-mono text-sm leading-normal"
        />
        <Button type="submit" disabled={busy || !call.trim()}>
          <Play /> {busy ? 'Running' : 'Run'}
        </Button>
      </div>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="mt-2.5 font-medium text-destructive [overflow-wrap:anywhere]">
          {problem}
        </p>
      )}
    </form>
  );
}
