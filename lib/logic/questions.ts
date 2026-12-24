/**
 * Makes quiz questions out of code by running it. No AI is involved, so they cost nothing,
 * and the answers can't be made up: each one is something the code was seen to do.
 *
 * Wrong options come from running the code with a small mistake in it (see run/edits.ts).
 * That makes them believable, and means the feedback can say what someone mixed up.
 */

import { PATTERNS, type Pattern } from './patterns/catalogue';
import { possibleEdits, type Edit } from './run/edits';
import { addProbes } from './run/probe';
import { run } from './run/sandbox';
import type { LogicQuestion, Outcome, RunnableCode, SampleRun, Trace } from './types';

export interface LogicRun extends RunnableCode {
  samples: SampleRun[];
}

export interface PlacedQuestion extends LogicQuestion {
  /** Which sample, and which step of it, shows the answer */
  sample: number;
  step: number;
}

export interface Option {
  text: string;
  /** What someone who picks this has mixed up */
  note: string | null;
}

export const OPTIONS = 4;
/** Longer values are too much to compare at a glance */
const MAX_OPTION_LENGTH = 90;
/** Longer calls are shown on their own, not in the middle of a sentence */
const MAX_INLINE_CALL = 56;
/** Each one is a run of the code, a few milliseconds long */
export const MAX_EDITS = 18;

interface TriedEdit {
  edit: Edit;
  /** What each sample came to with the edit made */
  outcomes: Outcome[];
}

interface Extras {
  /** Wrong options written by hand, for the first question about each sample */
  wrong?: (readonly Option[] | undefined)[];
  /** Mistakes to ask about before any others, most telling first */
  mistakes?: Edit[];
}

/** Up to `limit` questions about the samples, from easier to harder. */
export async function makeQuestions(code: LogicRun, limit = 4, extras: Extras = {}): Promise<PlacedQuestion[]> {
  const mistakes = await tryEdits(code, extras.mistakes ?? []);
  const edits = possibleEdits(code.code, code.language).filter((e) => !mistakes.some(({ edit }) => edit.code === e.code));
  const tried = await tryEdits(code, spread(edits, MAX_EDITS));
  const first = predict(code, tried, extras);
  // Don't ask about a change that the feedback on the first question gives away
  const given = first?.notes.join(' ') ?? '';
  const fresh = tried.filter(({ edit }) => !given.includes(`\`${edit.after || edit.before}\``));
  const questions = [
    first,
    loopCount(code),
    traceValue(code),
    nextLine(code),
    whatIf(code, mistakes, tried) ?? whatIf(code, fresh) ?? whatIf(code, tried),
  ].filter((q) => q !== null);

  // Too many: keep the ones that ask the most of people
  const importance: LogicQuestion['kind'][] = ['PREDICT_OUTPUT', 'WHAT_IF', 'TRACE_VALUE', 'NEXT_LINE', 'LOOP_COUNT'];
  const kept = new Set(
    [...questions].sort((a, b) => importance.indexOf(a.kind) - importance.indexOf(b.kind)).slice(0, limit),
  );
  return questions.filter((q) => kept.has(q));
}

export async function tryEdits({ language, samples }: LogicRun, edits: Edit[]): Promise<TriedEdit[]> {
  const tried: TriedEdit[] = [];
  for (const edit of edits) {
    try {
      const probed = addProbes(edit.code, language);
      const outcomes: Outcome[] = [];
      for (const sample of samples) outcomes.push((await run(probed, sample.call)).outcome);
      tried.push({ edit, outcomes });
    } catch {
      // The edit left something that can't be read as code
    }
  }
  return tried;
}

/* ── Kinds of question ─────────────────────────────────────────────── */

function predict({ code, samples }: LogicRun, tried: TriedEdit[], { wrong: written = [] }: Extras): PlacedQuestion | null {
  const usable = samples.flatMap(({ trace }, i) => (canBeOption(trace.outcome) ? [i] : []));
  const sample = usable.find((i) => written[i]) ?? usable[0];
  if (sample === undefined) return null;
  const { call, trace } = samples[sample]!;

  const right = say(trace.outcome);
  const byMistake = tried.flatMap(({ edit, outcomes }): Option[] => {
    const outcome = outcomes[sample]!;
    return canBeOption(outcome) ? [{ text: say(outcome), note: `You’d get this ${withEdit(edit)}.` }] : [];
  });
  return finish({
    kind: 'PREDICT_OUTPUT',
    ...asking(call, (it) => `What does ${it} ${trace.outcome.kind === 'error' ? 'end with' : 'return'}?`),
    right,
    wrong: [...(written[sample] ?? []), ...byMistake, ...nearMisses(right, code)],
    explanation: progress(trace, code) ?? `It returns \`${right}\`.`,
    sample,
    step: trace.steps.length - 1,
  });
}

/** About one of the edits in `tried`. What `others` come to makes wrong options as well. */
function whatIf({ code, samples }: LogicRun, tried: TriedEdit[], others = tried): PlacedQuestion | null {
  const kinds: Edit['kind'][] = ['boundary', 'swap', 'missing'];
  // The last sample tends to be the most interesting, and the first has been asked about already
  const order = samples.map((_, i) => i).filter((i) => canBeOption(samples[i]!.trace.outcome)).reverse();
  const now = (sample: number) => say(samples[sample]!.trace.outcome);
  const then = ({ outcomes }: TriedEdit, sample: number) => say(outcomes[sample]!);
  const changes = (tries: TriedEdit, sample: number) => canBeOption(tries.outcomes[sample]!) && then(tries, sample) !== now(sample);
  const byKind = (a: TriedEdit, b: TriedEdit) => kinds.indexOf(a.edit.kind) - kinds.indexOf(b.edit.kind);

  const ask = (pick: TriedEdit, sample: number, explanation: string) => {
    const { edit } = pick;
    const { call, trace } = samples[sample]!;
    const right = then(pick, sample);
    const changed = others.filter((t) => t !== pick && canBeOption(t.outcomes[sample]!));
    return finish({
      kind: 'WHAT_IF',
      ...asking(call, (it) => `${described(edit)} What does ${it} return now?`),
      right,
      wrong: [
        { text: now(sample), note: 'That’s what it returned before. The change does make a difference here.' },
        ...changed.map((t): Option => ({ text: then(t, sample), note: null })),
        ...nearMisses(right, code),
      ],
      explanation,
      sample,
      step: Math.max(0, trace.steps.findIndex((s) => s.line === edit.line)),
      line: edit.line,
    });
  };

  // Now and then the honest answer is "no difference", which is how mistakes slip through.
  // Only ask that if another input does show the difference.
  const unnoticed = order.flatMap((sample) =>
    tried.flatMap((pick) => {
      if (pick.edit.kind !== 'boundary' || !canBeOption(pick.outcomes[sample]!) || changes(pick, sample)) return [];
      const other = order.find((i) => i !== sample && changes(pick, i));
      return other === undefined || samples[other]!.call.includes('\n') ? [] : [{ pick, sample, other }];
    }),
  );
  if (unnoticed[0] && hash(code) % 3 === 0) {
    const { pick, sample, other } = unnoticed[0];
    return ask(
      pick,
      sample,
      `It makes no difference for this input, which is how mistakes like it go unnoticed. \`${samples[other]!.call}\` shows it: ${ending(pick.outcomes[other]!)} instead of \`${now(other)}\`.`,
    );
  }

  for (const sample of order) {
    const pick = tried.filter((t) => changes(t, sample)).sort(byKind)[0];
    if (!pick) continue;
    const { after, line, to = line, meaning } = pick.edit;
    const then = after ? 'With the change' : to > line ? 'Without those lines' : 'Without that line';
    return ask(
      pick,
      sample,
      `With the code as it was, the result is \`${now(sample)}\`. ${then}, ${ending(pick.outcomes[sample]!)}.${meaning ? ` ${meaning}` : ''}`,
    );
  }
  return null;
}

function traceValue({ code, samples }: LogicRun): PlacedQuestion | null {
  let best: { score: number; sample: number; step: number; name: string; time: number; runs: number } | undefined;
  for (const [sample, { trace }] of samples.entries()) {
    const wholeLines = linesThatRunWhole(trace);
    const inner = new Set(trace.steps.filter((s) => trace.calls[s.call]!.depth > 0).map((s) => s.line));
    for (const [step, { line, call, vars }] of trace.steps.entries()) {
      // A line that also runs in calls inside this one is hard to count along with
      if (!vars || !wholeLines.has(line) || inner.has(line)) continue;
      const times = trace.steps.flatMap((s, i) => (s.line === line ? [i] : []));
      const time = times.indexOf(step) + 1;
      for (const [name, value] of Object.entries(vars)) {
        if (!isShort(value) || value === 'undefined' || value.includes('a function') || name === 'this') continue;
        const values = new Set(valuesOf(trace, name, call));
        // The best place to stop is partway through, at something that has changed a few times
        const score = Math.min(values.size, 5) + (time > 1 ? 2 : 0) - Math.abs(step / trace.steps.length - 0.6);
        if ((values.size > 1 || times.length > 1) && score > (best?.score ?? 0)) {
          best = { score, sample, step, name, time, runs: times.length };
        }
      }
    }
  }
  if (!best) return null;

  const { sample, step, name, time, runs } = best;
  const { call, trace } = samples[sample]!;
  const at = trace.steps[step]!;
  const right = at.vars![name]!;
  // With one short call after another, it's how the value changes from call to call that counts
  const own = valuesOf(trace, name, at.call);
  const values = own.length > 2 ? own : valuesOf(trace, name);
  return finish({
    kind: 'TRACE_VALUE',
    ...asking(call, (it) => `Follow ${it}. What is \`${name}\` right after line ${at.line} runs${runs > 1 ? ` for the ${ordinal(time)} time` : ''}?`),
    right,
    wrong: [
      ...values.filter(isShort).map((text): Option => ({ text, note: `\`${name}\` is that at another point in this run.` })),
      ...nearMisses(right, code),
    ],
    explanation: `\`${name}\` goes ${chain(values)}.`,
    sample,
    step,
    line: at.line,
  });
}

function loopCount({ code, samples }: LogicRun): PlacedQuestion | null {
  const lines = code.split('\n');
  for (const [sample, { call, trace }] of samples.entries()) {
    if (trace.truncated) continue;
    const { steps } = trace;
    const loops = [...new Set(steps.filter((s) => isLoop(lines[s.line - 1])).map((s) => s.line))];
    const rounds = (loop: number) =>
      steps.filter((s) => s.line === loop && (s.kind === 'each' || (s.kind === 'check' && s.value === 'true'))).length;

    const candidates = [...linesThatRunWhole(trace)].flatMap((line) => {
      const loop = Math.max(...loops.filter((l) => isInside(lines, l, line)));
      if (loop < 0) return [];
      return [{ line, loop, rounds: rounds(loop), count: steps.filter((s) => s.line === line).length }];
    });
    const fair = candidates.filter((c) => c.rounds > 1 && c.rounds < 13 && c.count <= c.rounds);
    // A line that some rounds skip says more than one that always runs
    const pick = fair.find((c) => c.count < c.rounds) ?? fair[0];
    if (!pick) continue;

    const { line, loop, count } = pick;
    const isNested = steps.some((s) => s.line === line && trace.calls[s.call]!.depth > 0);
    return finish({
      kind: 'LOOP_COUNT',
      ...asking(call, (it) => `During ${it}, how many times does line ${line} run${isNested ? ', in all its calls together' : ''}?`),
      right: String(count),
      wrong: [pick.rounds, count + 1, count - 1, count + 2]
        .filter((n) => n !== count)
        .map((n) => ({
          text: String(n),
          note: n === pick.rounds ? `That’s how many times the loop goes round. Some of them don’t reach line ${line}.` : null,
        })),
      explanation:
        count < pick.rounds
          ? `The loop on line ${loop} goes round ${times(pick.rounds)}, but only ${count} of ${count === 1 ? 'those reaches' : 'those reach'} line ${line}.`
          : `Line ${line} runs once each time the loop on line ${loop} goes round, and that’s ${times(count)}.`,
      sample,
      step: steps.findIndex((s) => s.line === line),
      line,
      optionsAreCode: false,
    });
  }
  return null;
}

function nextLine({ code, samples }: LogicRun): PlacedQuestion | null {
  const lines = code.split('\n');
  const written = (line: number) => lines[line - 1]?.trim() ?? '';
  const option = (line: number) => `Line ${line}: ${written(line)}`;
  for (const [sample, { call, trace }] of samples.entries()) {
    const { steps } = trace;
    for (const [at, step] of steps.entries()) {
      const next = steps[at + 1];
      if (at < 3 || step.kind !== 'check' || next?.call !== step.call || next.line === step.line) continue;
      if (isLoop(written(step.line)) || /\?.*:/.test(written(step.line))) continue;

      const mentioned = new Set(written(step.line).match(/[A-Za-z_$][\w$]*/g));
      const values = Object.entries(known(trace, at)).filter(([name, value]) => mentioned.has(name) && isShort(value));
      const others = new Set(steps.filter((s) => s.call === step.call && s.kind !== 'enter').map((s) => s.line));
      others.delete(next.line);
      others.delete(step.line);
      if (!values.length || others.size < 2) continue;

      const result = step.value === 'true' || step.value === 'false' ? step.value : `\`${step.value}\``;
      return finish({
        kind: 'NEXT_LINE',
        ...asking(
          call,
          (it) => `Follow ${it}. The code gets to line ${step.line} for the ${ordinal(countOf(trace, at))} time, and ${list(values.map(([name, value]) => `\`${name}\` is \`${value}\``))}. Which line runs next?`,
        ),
        right: option(next.line),
        wrong: [...others].map((line) => ({ text: option(line), note: null })),
        explanation: `The check on line ${step.line} is ${result} here, so line ${next.line} runs next.`,
        sample,
        step: at + 1,
        line: step.line,
      });
    }
  }
  return null;
}

/** Ideas that are easy to take for each other, so they make fair wrong answers */
const LOOKALIKES: Partial<Record<Pattern['id'], Pattern['id'][]>> = {
  counting: ['grouping', 'running-total', 'seen-set'],
  grouping: ['counting', 'lookup-table', 'chunking'],
  'lookup-table': ['grouping', 'memoization', 'nested-loops'],
  'seen-set': ['counting', 'lookup-table', 'filter-and-map'],
  'running-total': ['best-so-far', 'counting', 'sliding-window'],
  'best-so-far': ['running-total', 'early-exit', 'top-few'],
  'early-exit': ['best-so-far', 'binary-search', 'guard-clauses'],
  'nested-loops': ['two-pointers', 'grid-walk', 'chunking'],
  'two-pointers': ['binary-search', 'sliding-window', 'nested-loops'],
  'sliding-window': ['running-total', 'two-pointers', 'chunking'],
  'binary-search': ['two-pointers', 'early-exit', 'recursion'],
  stack: ['queue', 'recursion', 'state-machine'],
  queue: ['stack', 'sliding-window', 'chunking'],
  recursion: ['tree-walk', 'nested-loops', 'stack'],
  'tree-walk': ['graph-search', 'nested-loops', 'backtracking'],
  'graph-search': ['tree-walk', 'backtracking', 'nested-loops'],
  backtracking: ['graph-search', 'nested-loops', 'building-up'],
  memoization: ['lookup-table', 'closures', 'counting'],
  debounce: ['retry', 'async-steps', 'memoization'],
  retry: ['async-steps', 'debounce', 'early-exit'],
  closures: ['object-with-state', 'recursion', 'events'],
  events: ['queue', 'closures', 'state-machine'],
  'batch-loading': ['pagination', 'memoization', 'chunking', 'nested-loops'],
  'error-handling': ['owner-check', 'retry', 'state-machine', 'early-exit'],
  'race-condition': ['idempotency', 'debounce', 'queue', 'memoization'],
  'owner-check': ['idempotency', 'race-condition', 'seen-set', 'state-machine', 'filter-and-map'],
  'missing-values': ['owner-check', 'state-machine', 'early-exit', 'text-parsing'],
  transaction: ['idempotency', 'race-condition', 'retry', 'queue', 'merging-records'],
  idempotency: ['transaction', 'debounce', 'queue', 'counting'],
  pagination: ['batch-loading', 'chunking', 'top-few', 'sliding-window'],
};

/**
 * "Which idea is this?" The answer comes from the catalogue, not from running anything.
 * Feedback on the other options says that the code doesn't do that, so `isMissing` has to be sure of it.
 */
export function spotPattern(pattern: Pattern, isMissing: (other: Pattern) => boolean = () => true): PlacedQuestion {
  const others = PATTERNS.filter((p) => p.id !== pattern.id && isMissing(p));
  const alike = [...(LOOKALIKES[pattern.id] ?? []), ...others.filter((p) => p.family === pattern.family).map((p) => p.id)];
  return finish({
    kind: 'SPOT_PATTERN',
    question: 'Which idea is this code built on?',
    call: null,
    right: pattern.name,
    wrong: alike.flatMap((id) => {
      const other = others.find((p) => p.id === id);
      return other ? [{ text: other.name, note: `Code like that ${other.does}. This code doesn’t.` }] : [];
    }),
    explanation: `This code ${pattern.does}. A sign to look for: ${pattern.spot}`,
    sample: 0,
    step: 0,
    optionsAreCode: false,
  })!;
}

/* ── Putting a question together ───────────────────────────────────── */

interface Draft extends Omit<PlacedQuestion, 'options' | 'answer' | 'notes' | 'optionsAreCode'> {
  right: string;
  wrong: Option[];
  optionsAreCode?: boolean;
}

/** Picks and mixes the options. Null if there aren't enough to choose from. */
function finish({ right, wrong, optionsAreCode = true, ...rest }: Draft): PlacedQuestion | null {
  const options: Option[] = [{ text: right, note: null }];
  for (const option of wrong) {
    if (options.length === OPTIONS) break;
    if (!options.some((o) => o.text === option.text)) options.push(option);
  }
  // Yes or no is a fair question, but anything else needs a real choice
  if (options.length < 3 && right !== 'true' && right !== 'false') return null;
  if (options.length < 2) return null;

  const mixed = shuffle(options, `${rest.question}${right}`);
  return {
    ...rest,
    options: mixed.map((o) => o.text),
    notes: mixed.map((o) => o.note),
    answer: mixed.findIndex((o) => o.text === right),
    optionsAreCode,
  };
}

/** Puts a short call in the question. A longer one goes below it, and the question says "this". */
function asking(call: string, write: (it: string) => string): Pick<PlacedQuestion, 'question' | 'call'> {
  const isShortCall = call.length <= MAX_INLINE_CALL && !/[\n;]/.test(call);
  return isShortCall ? { question: write(`\`${call}\``), call: null } : { question: write('this'), call };
}

/** Values that look right but aren't, for when mistakes in the code don't give enough of them */
function nearMisses(right: string, code: string): Option[] {
  const near: string[] = [];
  const isText = right.startsWith('"');
  if (right === 'true' || right === 'false') near.push(right === 'true' ? 'false' : 'true');
  else if (/^-?\d+(\.\d+)?$/.test(right)) {
    const n = Number(right);
    near.push(String(n + 1), String(n - 1), String(n + 2));
  } else {
    try {
      const value: unknown = JSON.parse(right);
      if (Array.isArray(value) && value.length > 1) {
        const write = (items: unknown[]) => `[${items.map((item) => JSON.stringify(item).replace(/([,:])(?=\S)/g, '$1 ')).join(', ')}]`;
        near.push(write([...value].reverse()), write(value.slice(0, -1)), write(value.slice(1)));
      } else if (typeof value === 'string') {
        // Letters in the wrong order, then other text that the code could have given
        if (/^\S{2,8}$/.test(value) && !code.includes(right)) near.push(JSON.stringify([...value].reverse().join('')));
        if (code.includes(right)) near.push(...(code.match(/"[^"\n]*"/g) ?? []).filter((text) => text.length > 3));
      }
    } catch {
      // Not a plain value. Changing a number in it still gives something believable.
    }
    const numbers = [...right.matchAll(/(?<![\w.])\d+(?![\w.])/g)];
    for (const by of [1, -1]) {
      for (const match of [numbers.at(-1), numbers[0]]) {
        const changed = Number(match?.[0]) + by;
        if (match && changed >= 0) near.push(right.slice(0, match.index) + changed + right.slice(match.index + match[0].length));
      }
    }
    near.push(isText ? '""' : right.startsWith('[') ? '[]' : right.startsWith('{') ? '{}' : 'undefined', 'undefined');
  }
  return near.filter((text) => text !== right).map((text) => ({ text, note: null }));
}

/* ── Words ─────────────────────────────────────────────────────────── */

export function say(outcome: Outcome): string {
  if (outcome.kind === 'stopped') return 'It never finishes';
  return outcome.kind === 'error' ? `An error: ${withoutType(outcome.text)}` : outcome.text;
}

function ending(outcome: Outcome): string {
  if (outcome.kind === 'stopped') return 'it never finishes';
  return outcome.kind === 'error' ? `it ends with the error “${withoutType(outcome.text)}”` : `it’s \`${outcome.text}\``;
}

function withoutType(error: string): string {
  return error.replace(/^\w*Error: /, '');
}

function described({ line, to = line, before, after }: Edit): string {
  if (after) return `Line ${line} is changed to \`${after}\`.`;
  return `Someone deletes ${to > line ? `lines ${line} to ${to}, the whole` : `line ${line},`} \`${before}\`.`;
}

function withEdit({ line, after, before }: Edit): string {
  return after ? `if line ${line} said \`${after}\`` : `if line ${line}, \`${before}\`, wasn’t there`;
}

/** How the variable that matters most gets to its last value */
function progress(trace: Trace, code: string): string | null {
  const result = say(trace.outcome);
  const outer = trace.calls.flatMap((c, i) => (c.depth === 0 ? [i] : []));
  if (outer.length > 1) {
    // Several calls, one after another
    const returned = trace.steps
      .filter((s) => s.kind === 'return' && outer.includes(s.call) && !/^(undefined|a function|.* \{.*\})$/.test(s.value ?? ''))
      .map((s) => s.value!);
    return returned.length > 1 && returned.every(isShort) ? `The calls return ${list(returned.map((v) => `\`${v}\``))}, in that order.` : null;
  }

  const [call] = outer;
  const end = trace.steps.findLast((s) => s.kind === 'return' && s.call === call);
  const returned = /\breturn [[.(]*([A-Za-z_$][\w$]*)/.exec(code.split('\n')[(end?.line ?? 0) - 1] ?? '')?.[1];
  const names = new Set(trace.steps.filter((s) => s.call === call).flatMap((s) => Object.keys(s.vars ?? {})));
  const [best] = [...names]
    .map((name) => ({ name, values: valuesOf(trace, name, call) }))
    .filter(({ name, values }) => name !== 'this' && values.length > 1 && values.every(isShort))
    .sort((a, b) => Number(b.name === returned) - Number(a.name === returned) || b.values.length - a.values.length);
  return best ? `\`${best.name}\` goes ${chain(best.values)}, and the result is \`${result}\`.` : null;
}

function chain(values: string[]): string {
  const shown = values.length > 7 ? [...values.slice(0, 5), '…', values.at(-1)!] : values;
  return shown.map((v) => (v === '…' ? v : `\`${v}\``)).join(' → ');
}

function times(n: number): string {
  return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
}

function ordinal(n: number): string {
  const last = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10;
  return `${n}${last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th'}`;
}

export function list(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/* ── Reading a trace ───────────────────────────────────────────────── */

/** The values a variable has, one after another: in one call, or in all of them */
function valuesOf(trace: Trace, name: string, call?: number): string[] {
  const values = trace.steps.flatMap((s) =>
    (call === undefined || s.call === call) && s.vars && Object.hasOwn(s.vars, name) ? [s.vars[name]!] : [],
  );
  return values.filter((value, i) => value !== values[i - 1]);
}

/** Every variable of the call that step `at` belongs to, as they stand then */
function known(trace: Trace, at: number): Record<string, string> {
  const { call } = trace.steps[at]!;
  return Object.assign({}, ...trace.steps.slice(0, at + 1).map((s) => (s.call === call ? s.vars : undefined)));
}

/** How many times the line of step `at` has been reached by then */
export function countOf(trace: Trace, at: number): number {
  const { line, kind } = trace.steps[at]!;
  return trace.steps.slice(0, at + 1).filter((s) => s.line === line && s.kind === kind).length;
}

/**
 * Lines that do one thing each time they run. On one like `if (x > best) best = x;`,
 * half of it can run without the other, so "how often does it run" has no single answer.
 */
function linesThatRunWhole({ steps }: Trace): Set<number> {
  const lines = new Set(steps.filter((s) => s.kind === 'line').map((s) => s.line));
  steps.forEach((step, i) => {
    const next = steps[i + 1];
    if (step.kind !== 'line' || (next?.line === step.line && next.call === step.call)) lines.delete(step.line);
  });
  return lines;
}

/** Whether a line is in the body of the loop that starts on another one, going by how far in they are */
function isInside(lines: string[], loop: number, line: number): boolean {
  if (line <= loop) return false;
  const indent = (n: number) => /^\s*/.exec(lines[n - 1] ?? '')![0].length;
  for (let n = loop + 1; n <= line; n++) {
    if (lines[n - 1]?.trim() && indent(n) <= indent(loop)) return false;
  }
  return true;
}

function isLoop(line: string | undefined): boolean {
  return /^\s*(\}\s*)?(for|while|do)\b/.test(line ?? '');
}

export function canBeOption(outcome: Outcome): boolean {
  if (outcome.kind === 'stopped') return outcome.text.startsWith('It never finishes');
  return isShort(outcome.text) && !/^(undefined|a promise|a function)$/.test(outcome.text);
}

export function isShort(value: string): boolean {
  return value.length <= MAX_OPTION_LENGTH && !value.includes('…');
}

/* ── Mixing ────────────────────────────────────────────────────────── */

/** At most `max` items, taken evenly from the whole list */
export function spread<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  return Array.from({ length: max }, (_, i) => items[Math.floor((i * items.length) / max)]!);
}

export function hash(text: string): number {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return state >>> 0;
}

/** Puts items in an order that looks random but is always the same for the same `seed` */
export function shuffle<T>(items: T[], seed: string): T[] {
  let state = hash(seed);
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    const j = (state >>> 0) % (i + 1);
    [mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
  }
  return mixed;
}
