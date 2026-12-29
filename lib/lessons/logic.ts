/**
 * Writes a lesson about one function. AI explains it, but what the code does is never taken
 * from AI: the examples are run, and the answers to most questions are read off those runs.
 */

import { AIError, generateJson } from '../ai';
import { logger } from '../logger';
import { LANGUAGE_NAMES } from '../logic/code/parser';
import type { LogicTarget } from '../logic/code/select';
import { findBug } from '../logic/find-bug';
import { withoutGuards } from '../logic/guards';
import { exampleOf } from '../logic/patterns/bank';
import { isPatternId, patternById, type Pattern, type PatternId } from '../logic/patterns/catalogue';
import { makeQuestions, spotPattern, type LogicRun, type PlacedQuestion } from '../logic/questions';
import { makeRunnable } from '../logic/run/probe';
import { run } from '../logic/run/sandbox';
import type { SampleRun, Trace } from '../logic/types';
import { FIX_EXAMPLE, LOGIC } from './prompts';
import { draftFromRun, draftsFromAI } from './quiz';
import { exampleSchema, logicSchema, type WrittenExample, type WrittenLogic } from './schemas';
import type { CodeStep, Demo, LogicContent, QuizDraft, WritingContext, WrittenLesson } from './types';

const MAX_SAMPLES = 3;
const MAX_STEPS = 6;

/** Throws an AIError if AI can't write it. basicLogicLesson() still can. */
export async function writeLogicLesson(content: LogicContent, context: WritingContext): Promise<WrittenLesson> {
  const written = await generateJson({
    task: 'logic-lesson',
    userId: context.userId,
    shareable: context.shareable,
    instructions: LOGIC,
    input: describe(content, context.project),
    schema: logicSchema,
  });

  const target = withoutMistakes(content.target, written.notThere);
  const patterns = patternsOf(target, written.idea);
  const main = patterns[0] ? patternById(patterns[0]) : null;
  const demo = (await makeDemo(content, written.demo, context)) ?? (main && libraryDemo(main));

  const why = await draftsFromAI(written.questions, 2, {
    code: numbered(target.code),
    shown: target.code,
    userId: context.userId,
    shareable: context.shareable,
    difficulty: context.difficulty,
    pattern: main,
  });

  const questions = await quizFrom({ target }, demo, main);
  // Not about the library's example, which has a question like it already
  const bug = demo && demo.origin !== 'example' ? await findBug(demo.run, questions.find((q) => q.type === 'WHAT_IF')?.details.line) : null;

  return {
    status: 'COMPLETED',
    title: written.title.trim() || undefined,
    summary: written.summary.trim(),
    explanation: '',
    analogy: written.analogy.trim(),
    patterns,
    logic: {
      ...content,
      target,
      steps: cleanSteps(written.steps, target.code),
      insight: written.insight.trim(),
      breaks: written.breaks.filter((b) => b.title.trim() && b.text.trim()).slice(0, 3),
      demo,
    },
    quizzes: [...questions, ...why, ...(demo && bug ? [draftFromRun(bug, demo.run, main)] : [])],
  };
}

/** The same lesson from what is known without AI: which idea it is, where, and an example of it. */
export async function basicLogicLesson(content: LogicContent): Promise<WrittenLesson> {
  const patterns = patternsOf(content.target, '');
  const main = patterns[0] ? patternById(patterns[0]) : null;
  // Without AI there's nobody to come up with calls to try, so the library's example has to do
  const demo = main && libraryDemo(main);
  const lines = content.target.patterns[0]?.lines ?? [];
  return {
    status: 'PARTIAL',
    summary: main ? `This function ${main.does}.` : '',
    explanation: '',
    analogy: '',
    patterns,
    logic: {
      ...content,
      steps: main && lines.length ? [{ from: Math.min(...lines), to: Math.max(...lines), title: main.name, text: main.what }] : [],
      insight: main?.why ?? '',
      breaks: main ? [{ title: 'A common mistake', text: main.pitfall }] : [],
      demo,
    },
    quizzes: await quizFrom(content, demo, main),
  };
}

/* ── What the AI gets to see ───────────────────────────────────────── */

function describe({ target, bundle }: LogicContent, project: string): string {
  const ideas = target.patterns.map(({ id, lines }) => `${id} (line ${lines.join(', ')})`).join('; ');
  const usesMore = bundle && bundle.code.replace(/\s/g, '') !== target.code.replace(/^export\s+(default\s+)?/, '').replace(/\s/g, '');
  return [
    `Project: ${project}`,
    `File: ${target.path}`,
    `Language: ${LANGUAGE_NAMES[target.language]}`,
    `Function: ${[target.owner, target.name].filter(Boolean).join('.') || '(a script without functions)'}`,
    `Ideas recognized: ${ideas || 'none'}`,
    `Can be run as it is: ${bundle ? 'yes' : 'no'}`,
    `<code>\n${numbered(target.code)}\n</code>`,
    ...(usesMore ? [`What it runs together with:\n<code>\n${bundle.code}\n</code>`] : []),
  ].join('\n');
}

export function numbered(code: string, from = 1): string {
  const lines = code.split('\n');
  const width = String(from + lines.length - 1).length;
  return lines.map((line, i) => `${String(from + i).padStart(width)}  ${line}`).join('\n');
}

/** The analyser goes by the shape of code. AI has read it, so it can say that something isn't what it looks like. */
function withoutMistakes(target: LogicTarget, notThere: string[]): LogicTarget {
  const mistakes = new Set(notThere.map((id) => id.trim().toLowerCase()));
  return { ...target, patterns: target.patterns.filter((p) => !mistakes.has(p.id)) };
}

/** The main idea first. AI may pick another of those recognised, or name one if none was. */
function patternsOf(target: LogicTarget, idea: string): PatternId[] {
  const recognised = target.patterns.map((p) => p.id);
  const named = idea.trim().toLowerCase();
  if (!isPatternId(named) || (recognised.length && !recognised.includes(named))) return recognised;
  return [named, ...recognised.filter((id) => id !== named)];
}

/** Lines that exist, in order, without two steps about the same ones */
function cleanSteps(steps: WrittenLogic['steps'], code: string): CodeStep[] {
  const last = code.split('\n').length;
  const kept: CodeStep[] = [];
  for (const { from, to, title, text } of [...steps].sort((a, b) => a.from - b.from)) {
    const start = Math.max(from, (kept.at(-1)?.to ?? 0) + 1);
    const end = Math.min(Math.max(from, to), last);
    if (start > end || !text.trim()) continue;
    kept.push({ from: start, to: end, title: title.trim(), text: text.trim() });
    if (kept.length === MAX_STEPS) break;
  }
  return kept;
}

/* ── Code to follow ────────────────────────────────────────────────── */

async function makeDemo({ target, bundle }: LogicContent, written: WrittenExample, context: WritingContext): Promise<Demo | null> {
  /** Without code of its own, an example is about the function itself */
  const attempt = async (example: WrittenExample) => {
    const code = example.code.trim();
    const isOwn = !code && bundle !== null;
    const { run, problems } = await tryOut(isOwn ? bundle.code : code, isOwn ? bundle.language : 'javascript', example.calls);
    return { demo: run && ({ origin: isOwn ? 'own' : 'rewrite', run } satisfies Demo), problems };
  };
  const first = await attempt(written);
  if (first.demo) return first.demo;

  try {
    const fixed = await generateJson({
      task: 'fix-example',
      userId: context.userId,
      shareable: context.shareable,
      instructions: FIX_EXAMPLE,
      input: [
        `The original, in ${LANGUAGE_NAMES[target.language]}:\n<code>\n${target.code}\n</code>`,
        `The original can be run as it is: ${bundle ? 'yes' : 'no'}`,
        `The example:\n<code>\n${written.code.trim() || bundle?.code || '(none)'}\n</code>`,
        `What went wrong:\n${first.problems.map((p) => `- ${p}`).join('\n') || '- There were no calls to try.'}`,
      ].join('\n\n'),
      schema: exampleSchema,
    });
    const second = await attempt(fixed);
    if (second.demo) return second.demo;
    logger.info('[lesson] No example worked, using one from the library', { function: target.name, problems: second.problems });
  } catch (error) {
    if (!(error instanceof AIError)) throw error;
  }
  return null;
}

function libraryDemo(pattern: Pattern): Demo {
  return { origin: 'example', run: exampleOf(pattern.id).run };
}

/** Runs every call. The ones that show something become samples. */
export async function tryOut(
  code: string,
  language: LogicRun['language'],
  calls: { call: string; shows: string }[],
): Promise<{ run: LogicRun | null; problems: string[] }> {
  let runnable;
  try {
    runnable = makeRunnable(code, language);
  } catch (error) {
    return { run: null, problems: [`The code can't be read: ${error instanceof Error ? error.message : String(error)}`] };
  }

  const samples: SampleRun[] = [];
  const problems: string[] = [];
  for (const { call: written, shows } of calls) {
    const call = cleanCall(written);
    if (!call || samples.length === MAX_SAMPLES || samples.some((s) => s.call === call)) continue;
    const trace = await run(runnable.probed, call);
    const problem = problemWith(trace);
    if (problem) problems.push(`\`${call}\` ${problem}`);
    else samples.push({ call, label: shows.trim(), trace });
  }
  // Something that only ever fails doesn't show how it works
  const isUseful = samples.some((s) => s.trace.outcome.kind === 'value');
  return { run: isUseful ? { ...runnable, samples } : null, problems };
}

function problemWith({ outcome, steps }: Trace): string | null {
  if (outcome.kind === 'stopped') return `was stopped: ${outcome.text}`;
  // An error that the code throws on purpose is worth showing. One by accident means the example is broken.
  if (outcome.kind === 'error' && !steps.some((s) => s.kind === 'throw')) return `failed: ${outcome.text}`;
  if (outcome.kind === 'value' && outcome.text === 'undefined') return 'returned undefined';
  return steps.length < 2 ? 'did nothing that can be followed' : null;
}

/** `await f(1);` and `console.log(f(1))` are common ways to write a call, but only `f(1)` gives its value */
function cleanCall(call: string): string {
  const bare = call.trim().replace(/;+$/, '').replace(/^await\s+/, '');
  return /^console\.log\(([\s\S]*)\)$/.exec(bare)?.[1]?.trim() ?? bare;
}

/* ── Questions ─────────────────────────────────────────────────────── */

/** The questions to ask on the page of the lesson, below the code */
export async function quizFrom({ target }: Pick<LogicContent, 'target'>, demo: Demo | null, main: Pattern | null): Promise<QuizDraft[]> {
  // Only when the analyser and the AI agree, because a wrong answer here would teach the wrong thing
  const isSure = target.patterns.some((p) => p.id === main?.id);
  const about: QuizDraft[] = main && isSure ? [spotInCode(target, main)] : [];
  if (!demo) return about;
  const questions = demo.origin === 'example' && main ? aboutExample(main) : await aboutDemo(demo, main);
  return [...about, ...questions.map((q) => draftFromRun(q, demo.run, main))];
}

function aboutExample(pattern: Pattern): PlacedQuestion[] {
  const questions = exampleOf(pattern.id).questions.filter((q) => q.kind !== 'SPOT_PATTERN' && q.kind !== 'FIND_BUG');
  // The last one is about what happens with a mistake in it, and that's what these ideas are for
  return pattern.family === 'apps' ? [...questions.slice(0, -1).slice(0, 2), ...questions.slice(-1)] : questions.slice(0, 3);
}

async function aboutDemo({ run }: Demo, pattern: Pattern | null): Promise<PlacedQuestion[]> {
  return makeQuestions(run, 3, { mistakes: pattern?.family === 'apps' ? await withoutGuards(run) : [] });
}

/** "Which idea is this?", about their own code */
function spotInCode({ code, patterns }: LogicTarget, pattern: Pattern): QuizDraft {
  // Whether code deals with a risk isn't always seen by the rules. Saying that it doesn't could be wrong.
  const isMissing = (other: Pattern) => other.family !== 'apps' && !patterns.some((p) => p.id === other.id);
  const { options, answer, notes, explanation, question } = spotPattern(pattern, isMissing);
  return {
    type: 'SPOT_PATTERN',
    question,
    options,
    correctAnswer: options[answer]!,
    explanation,
    codeContext: code,
    difficulty: 'BEGINNER',
    xpReward: 5,
    pattern: pattern.id,
    details: { notes, optionsAreCode: false, call: null, line: null, seeAt: null },
  };
}
