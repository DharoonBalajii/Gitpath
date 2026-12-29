/**
 * "We broke one line. Which one?" Makes a believable mistake in code that works, and asks where
 * it is. Running the code shows what the mistake does to an example, and that none of the other
 * lines on offer could be the one.
 *
 * These questions are for the Practice page. In a lesson, the right code is on the same page.
 */

import { asCode } from '../utils/code';
import { ordinal } from '../utils/ordinal';
import {
  canBeOption,
  countOf,
  hash,
  isShort,
  list,
  MAX_EDITS,
  OPTIONS,
  say,
  shuffle,
  spread,
  tryEdits,
  type LogicRun,
  type PlacedQuestion,
} from './questions';
import { possibleEdits, type Edit, type EditKind } from './run/edits';
import { addProbes } from './run/probe';
import { run } from './run/sandbox';
import type { LineStart, Outcome, Trace, TraceStep } from './types';

/** Mistakes that leave their line where it was, so that it can be pointed at */
const BUGS: EditKind[] = ['slip', 'boundary', 'opposite', 'swap'];
/** Looking for lines that can't be to blame takes some dozens of runs */
const MAX_TRIES = 8;

interface Bug {
  edit: Edit;
  sample: number;
  actual: Outcome;
}

/** `asked` is a line that another question has made a mistake in already. */
export async function findBug(code: LogicRun, asked: number | null = null): Promise<PlacedQuestion | null> {
  const tried = await tryEdits(code, spread(possibleEdits(code.code, code.language, BUGS), MAX_EDITS));
  const bugs = tried.flatMap(({ edit, outcomes }) =>
    outcomes.flatMap((actual, sample): Bug[] => (isVisible(code.samples[sample]!.trace.outcome, actual) ? [{ edit, sample, actual }] : [])),
  );
  const ranked = bugs.map((bug) => ({ bug, worth: worthOf(bug, asked) })).sort((a, b) => b.worth - a.worth);

  let best: { bug: Bug; others: number[] } | null = null;
  for (const { bug } of ranked.slice(0, MAX_TRIES)) {
    const others = await blameless(code, bug);
    if (others.length > (best?.others.length ?? 1)) best = { bug, others };
    if (others.length === OPTIONS - 1) break;
  }
  return best && ask(code, best.bug, best.others);
}

/** Whether what the code returns shows that something is wrong */
function isVisible(expected: Outcome, actual: Outcome): boolean {
  if (expected.kind !== 'value' || !canBeOption(expected) || /\b(NaN|undefined)\b/.test(expected.text)) return false;
  if (actual.kind === 'stopped' ? !canBeOption(actual) : !isShort(actual.text) || actual.text.includes('Iterator')) return false;
  return say(actual) !== say(expected);
}

function worthOf({ edit: { kind, line, before, after, code }, actual }: Bug, asked: number | null): number {
  // Hardly anyone makes these
  const isOdd = /\bunshift\(/.test(after) || before.replace(' - ', ' + ') === after || /^(let|var) \w+ = 1;?$/.test(after);
  // With nothing left of the result, there's little to go by
  const isEmpty = /^(\[\]|\{\}|""|NaN|undefined)$/.test(actual.text);
  // A line that says the opposite of what it should is easier to spot
  const isSubtle = kind === 'slip' || kind === 'boundary';
  // The rest is up to chance, so that they aren't all alike
  return (
    (hash(code) % 100) / 200 + (actual.kind === 'value' ? 1 : 0) + (isSubtle ? 0.5 : 0) -
    (isOdd ? 2 : 0) - (isEmpty ? 1 : 0) - (line === asked ? 1 : 0)
  );
}

/** Up to three other lines. None of them can be to blame: no small change to one puts the example right. */
async function blameless({ language, samples }: LogicRun, { edit, sample }: Bug): Promise<number[]> {
  const { call, trace } = samples[sample]!;
  const follow = (code: string) => run(addProbes(code, language), call);
  const changes = possibleEdits(edit.code, language, [...BUGS, 'missing', 'nudge']);

  const ran = [...(await follow(edit.code)).steps, ...trace.steps].filter(isOfItsLine).map((s) => s.line);
  const lines = [...new Set(ran)].filter((line) => line !== edit.line);
  // Lines where something could have gone wrong make people think the most
  const suspects = new Set(changes.filter(({ kind }) => BUGS.includes(kind)).map(({ line }) => line));
  const inOrder = shuffle(lines, edit.code).sort((a, b) => Number(suspects.has(b)) - Number(suspects.has(a)));

  const found: number[] = [];
  for (const line of inOrder) {
    if (found.length === OPTIONS - 1) break;
    let isToBlame = false;
    for (const change of changes) {
      if (change.line !== line || isToBlame) continue;
      try {
        isToBlame = say((await follow(change.code)).outcome) === say(trace.outcome);
      } catch {
        // The change left something that can't be read as code
      }
    }
    if (!isToBlame) found.push(line);
  }
  return found;
}

async function ask({ code, language, samples }: LogicRun, { edit, sample, actual }: Bug, others: number[]): Promise<PlacedQuestion> {
  const { call, trace } = samples[sample]!;
  const follow = async (text: string): Promise<FullTrace> => ({ starts: [], callers: [], ...(await run(addProbes(text, language, true), call)) });
  const [right, broken] = [await follow(code), await follow(edit.code)];
  const turn = turningPoint(right, broken, edit.line);
  const howFar = aroundTheMistake(right, broken, edit.line);
  const lines = edit.code.split('\n');
  const shown = [edit.line, ...others].sort((a, b) => a - b);
  return {
    kind: 'FIND_BUG',
    question: 'We broke one line of this code. Which one?',
    call: null,
    options: shown.map((line) => `Line ${line}: ${lines[line - 1]!.trim()}`),
    answer: shown.indexOf(edit.line),
    notes: shown.map((line) => (line === edit.line ? null : howFar(line))),
    explanation: [`Line ${edit.line} should be ${asCode(edit.before)}.`, effect(turn, edit)].filter(Boolean).join(' '),
    sample,
    step: turn?.was.at ?? 0,
    optionsAreCode: true,
    bug: { code: edit.code, symptom: { call, expected: trace.outcome.text, actual } },
  };
}

/* ── Where two runs part ───────────────────────────────────────────── */

/** A run that also says when lines started, and which call made another */
type FullTrace = Trace & Required<Pick<Trace, 'starts' | 'callers'>>;

/** A step of a run */
interface Place extends TraceStep {
  trace: FullTrace;
  at: number;
}

/** Where the broken code first does something else than it did */
interface Turn {
  was: Place;
  /** Null if the broken code ended there */
  is: Place | null;
  /** Variables that are different, if it's still the same step */
  changed: string[];
  /** Of several calls that run at the same time, another one went on instead. So the two can't be compared. */
  isElsewhere: boolean;
}

const THE_END = { is: null, changed: [] as string[], isElsewhere: false };

function parting(right: FullTrace, broken: FullTrace, counts: (step: TraceStep) => boolean): Turn | null {
  const places = (trace: FullTrace) => trace.steps.flatMap((step, at): Place[] => (counts(step) ? [{ ...step, trace, at }] : []));
  const after = places(broken);
  for (const [i, was] of places(right).entries()) {
    const is = after[i];
    if (!is) return { was, ...THE_END };
    const [before, now] = [inSight(was), inSight(is)];
    const isSameStep = was.kind === is.kind && was.line === is.line;
    const changed = [...before.keys()].filter((name) => now.has(name) && now.get(name) !== before.get(name));
    if (isSameStep && !changed.length && was.value === is.value) continue;

    const [ours, theirs] = [stackAt(was), stackAt(is)];
    // It's fine if one of them is in something that the other one called
    const isElsewhere = !ours.every((call, i) => i >= theirs.length || call === theirs[i]);
    return { was, is, changed: isSameStep && !isElsewhere ? changed : [], isElsewhere };
  }
  return null;
}

/** A call and the ones that led to it, outermost first */
function stackOf(call: number, callers: number[]): number[] {
  return call ? [...stackOf(callers[call]!, callers), call] : [];
}

/** The call whose code was running. A small function belongs to the one it's written in. */
function runningAt({ kind, call, trace: { callers } }: Place): number {
  return kind === 'enter' || kind === 'callback' ? callers[call]! : call;
}

/** The calls that were busy, with numbers that mean the same in both runs. Small functions don't count, as one run can have more of them. */
function stackAt(place: Place): number[] {
  const { steps, callers } = place.trace;
  return stackOf(runningAt(place), callers).map((call) => steps.filter((s) => s.kind === 'enter' && s.call <= call).length);
}

/** Whether a step is something that came of its line. What's printed, or a timer, only knows the line before it. */
function isOfItsLine({ kind }: TraceStep): boolean {
  return !['enter', 'wait', 'time', 'log'].includes(kind);
}

function isCompared(step: TraceStep): boolean {
  return step.kind === 'enter' || isOfItsLine(step);
}

/** Where in a run something came of a line */
function stepsOn(line: number, { steps }: Trace): number[] {
  return steps.flatMap((step, i) => (step.line === line && isOfItsLine(step) ? [i] : []));
}

/** Where the statement starts that a line belongs to. Some pieces of a statement have a start of their own. */
function startOf(line: number, starts: LineStart[]): number | undefined {
  const around = starts.filter((s) => s.line <= line && line <= s.to);
  return around.sort((a, b) => a.to - a.line - (b.to - b.line))[0]?.line;
}

/** Every variable that the code can use at a step. A small function can use the ones around it too. */
function inSight({ trace: { steps, callers }, at, kind, call }: Place): Map<string, string> {
  const inReach = kind === 'callback' ? [callers[call], call] : [call];
  return new Map(steps.slice(0, at + 1).flatMap((step) => (inReach.includes(step.call) ? Object.entries(step.vars ?? {}) : [])));
}

/* ── What the mistake does ─────────────────────────────────────────── */

/** `isHere` says whether it shows on the line with the mistake. Some take a while. */
function turningPoint(right: FullTrace, broken: FullTrace, line: number): (Turn & { isHere: boolean }) | null {
  const isError = broken.outcome.kind === 'error';
  const own = [line, startOf(line, broken.starts.filter((s) => !s.isPart))];
  // Yes or no from a small function says a lot, unless it's about something else. Other answers can be there just to
  // put things in order, so they only count if there's nothing else to see.
  for (const answers of [/^(true|false)$/, /^$/, /^/]) {
    const turn = parting(right, broken, (step) => (step.kind === 'callback' ? answers.test(step.value ?? '') : isCompared(step)));
    if (!turn || (!turn.is && !isError) || (turn.is?.kind === 'callback' && turn.changed.length)) continue;
    return { ...turn, isHere: own.includes((turn.is ?? turn.was).line) || !stepsOn(line, broken).length };
  }
  // Some errors come from what isn't compared here, such as a timer that goes off
  const at = right.steps.length - 1;
  return isError ? { was: { ...right.steps[at]!, trace: right, at }, ...THE_END, isHere: false } : null;
}

/** Without a turn, it only changed when things happen */
function effect(turn: ReturnType<typeof turningPoint>, { line, before, after }: Edit): string | null {
  const count = (text: string, part: string) => text.replaceAll('!==', '').split(part).length;
  const isShorter = after.length < before.length;
  const lost = ['await', '() =>', '...', '!', '+ 1', '- 1'].find((part) => isShorter && count(after, part) < count(before, part));
  const { was, is, isHere, changed, isElsewhere } = turn ?? { was: null, ...THE_END, isHere: false };
  /** The line was done before, and nothing looked wrong */
  const isLate = !!is && !isHere && stepsOn(line, is.trace).some((at) => at < is.at);
  if (was && is && !isElsewhere) {
    const isLast = is.kind === 'return' && is.at === is.trace.steps.length - 1;
    if (isLast && isHere && lost !== 'await') return 'Everything goes right until then.';
    const [past, now] = [inSight(was), inSight(is)];
    const name = changed.find((n) => isShort(past.get(n)!) && isShort(now.get(n)!));
    // What it returns at the very end is what the example shows already
    const isAnswer = !changed.length && was.kind === is.kind && was.line === is.line && (isHere || !isLast);
    const what = name
      ? `${asCode(name)} is ${asCode(now.get(name)!)} instead of ${asCode(past.get(name)!)}${isHere ? '' : later(is)}`
      : isAnswer
        ? `${comesTo(is, isHere)} ${asCode(is.value!)} instead of ${asCode(was.value!)}`
        : null;
    // Nobody could tell from that why it matters
    const isPuzzling = lost === '...' ? isLate : !isHere && (lost === 'await' || lost === '() =>');
    if (what && !isPuzzling) return `${lost ? `Without ${asCode(lost)}` : 'With the mistake'}, ${what}${isHere ? when(is, after, changed) : ''}.`;
  }
  if (lost === 'await') return 'Without `await`, the code doesn’t wait to see how that turns out.';
  if (lost === '() =>') return 'Without `() =>`, that runs right away instead of later.';
  if (lost === '...' && isLate && /\[\.\.\.[\w$.]+\]/.test(before)) {
    return 'Without `...`, that’s the same list and not a copy, so later changes show up there too.';
  }
  return isHere && !is ? 'That’s where the error comes from.' : null;
}

function comesTo({ kind, value, line }: Place, isHere: boolean): string {
  if (kind === 'throw') return isHere ? 'the error is' : `the error in line ${line} is`;
  const isCheck = kind === 'check' || value === 'true' || value === 'false';
  if (isCheck && kind !== 'return') return isHere ? 'the check comes to' : `the check in line ${line} comes to`;
  return isHere ? 'it returns' : `line ${line} returns`;
}

/** What the line had to work with, or how often it had gone right before */
function when(is: Place, line: string, changed: string[]): string {
  // A loop's own variable depends on nothing but the round
  if (!changed.length || (is.kind !== 'check' && is.kind !== 'each')) {
    const used = variablesIn(line);
    const known = [...inSight(is)].filter(
      ([name, value]) => used.has(name) && !changed.includes(name) && !isOutdated(name, is) && value.length <= 40,
    );
    // The closest ones say the most
    if (known.length) return ` when ${list(known.slice(-3).map(([name, value]) => `${asCode(name)} is ${asCode(value)}`))}`;
  }
  const time = countOf(is.trace, is.at);
  return time > 1 ? ` the ${ordinal(time)} time` : '';
}

/** What a small function changes in the code around it is only noted once the whole line is done */
function isOutdated(name: string, { trace: { steps, callers }, at, kind, call, vars = {} }: Place): boolean {
  if (kind !== 'callback' || name in vars) return false;
  const next = steps.slice(at).find((step) => step.call === callers[call]);
  return !next || name in (next.vars ?? {});
}

/** Not the words in a text, and not the names of properties: only `item` and `sum` in `sum + item.count` */
function variablesIn(line: string): Set<string> {
  return new Set(line.replace(/'[^']*'|"[^"]*"/g, '').match(/(?<![\w$]|(?:^|[^.])\.)[A-Za-z_$][\w$]*(?![\w$]*:)/g));
}

function later({ kind, line, call, trace }: Place): string {
  return kind === 'enter' ? ` when ${asCode(trace.calls[call]!.name)} starts` : ` after line ${line}`;
}

/* ── For someone who picked another line ───────────────────────────── */

/** Says how things stand when another line runs, or null if that isn't sure */
function aroundTheMistake(right: FullTrace, broken: FullTrace, bug: number): (line: number) => string | null {
  const { steps, starts, callers, outcome, truncated } = broken;
  const nothing = () => null;
  const turn = parting(right, broken, isCompared);
  if (!turn && (truncated || outcome.kind !== 'error')) return nothing;
  /** The first step that's different, or the end if the code didn't get that far */
  const is = turn?.is ?? null;
  const until = is?.at ?? steps.length;
  /** Whether something came of a line before that */
  const isDone = (s: LineStart) =>
    stepsOn(s.line, broken).some((at) => at >= s.step && at < until && (s.isPart || steps[at]!.call === s.call));

  // The mistake can be in a statement that starts on a line above
  const home = startOf(bug, starts.filter((s) => s.step <= until));
  if (home === undefined) return nothing;
  const runs = (line: number) => starts.flatMap((s, i) => (s.line === line ? [i] : []));
  const before = runs(home).filter((i) => starts[i]!.step <= until);
  const last = before.at(-1)!;

  /** The call where it shows, and the ones that led to it */
  const inCall = is ? runningAt(is) : starts.at(-1)!.call;
  const stack = stackOf(inCall, callers);
  const isWaiting = (call: number, at: number) => steps.slice(0, at).findLast((step) => step.call === call)?.kind === 'wait';
  /** Whether a statement starting means that a line is over. While a function waits, the code that called it can go on. */
  const isNext = (s: LineStart, { call }: LineStart) =>
    !s.isPart && (s.call === call || (stackOf(call, callers).includes(s.call) && !isWaiting(call, s.step)));
  const isOver = (i: number) => starts.some((s, j) => j > i && s.step <= until && isNext(s, starts[i]!));

  // If the code calls itself, the line can be busy more than once
  const own = is?.line === home ? before.findLast((i) => starts[i]!.call === inCall) : undefined;
  const busy = own ?? before.findLast((i) => stack.includes(starts[i]!.call) && !isOver(i) && (is || !isDone(starts[i]!)));
  // With the line running in several calls at the same time, there may be no telling which of them it was
  const isUnclear =
    is && busy !== undefined
      ? turn!.isElsewhere
      : before.some((i) => !stack.includes(starts[i]!.call) && !isDone(starts[i]!) && isWaiting(starts[i]!.call, until));
  if (isUnclear && before.length > 1) return nothing;

  /** The line was done, and it takes a while to show. From its first run on, nothing is sure to be right. */
  const isLate = busy === undefined && isDone(starts[last]!);
  const origin = busy ?? (isLate ? before[0]! : last);
  const from = starts[origin]!;
  const isFine = (s: LineStart) => (s.isPart && s.call === from.call ? s.line < bug : !isLate && s.step <= until && !isNext(s, from));
  const wrong = starts.findIndex((s, i) => i > origin && !isFine(s));

  const calling = new Set<number>();
  /** Lines that may not have been over by then, such as a piece like `.map(…)` on a line of its own */
  const unsure = new Set<number>();
  for (const call of stackOf(from.call, callers).slice(1)) {
    const first = starts.findIndex((s) => s.call === call);
    const inCaller = starts.slice(0, first).filter((s) => s.call === callers[call]);
    const { line, to } = inCaller.findLast((s) => !s.isPart)!;
    // If the statement goes on below, that's where the call may be, unless the function starts right here
    const isThere = line === to || steps.find((step) => step.call === call)?.line === line;
    (isThere ? calling : unsure).add(line);
    unsure.add(inCaller.at(-1)!.line);
  }

  return (line) => {
    const all = runs(line);
    const fine = all.filter((i) => wrong < 0 || i < wrong);
    if (!all.length && !truncated) return `The code never gets to line ${line} here.`;
    const isEnd = outcome.kind === 'error' && all.at(-1) === starts.length - 1 && starts.at(-1)!.step === steps.length;
    if (isEnd && fine.length < all.length) return `The error shows up in line ${line}, but something has already gone wrong before that.`;
    if (!fine.length) return `Something has already gone wrong before line ${line}.`;
    if (calling.has(line)) return `It goes wrong in the code that line ${line} calls.`;
    // It ran while the line with the mistake was waiting. That may have asked for the wrong thing already.
    if (fine.some((i) => i > origin && !stackOf(starts[i]!.call, callers).includes(from.call))) return null;

    const isOpen = fine.length === all.length && fine.some((i) => !isDone(starts[i]!));
    if (line === home || unsure.has(line) || isOpen) return `Everything is still right when line ${line} starts.`;
    if (fine.length < all.length || (truncated && fine.length > 1)) {
      return `The first time line ${line} ${isDone(starts[fine[0]!]!) ? 'runs' : 'starts'}, everything is still right.`;
    }
    return fine.length > 1 ? `Every time line ${line} runs, everything is still right.` : `Everything is still right after line ${line}.`;
  };
}
