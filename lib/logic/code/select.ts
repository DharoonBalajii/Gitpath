/** Picks the functions of a project that are best to learn from. */

import type { PatternId } from '../patterns/catalogue';
import { detectPatterns, type Match } from './detect';
import { readFunctions, type Facts } from './facts';
import { languageOf, withTree, type CodeLanguage } from './parser';

export interface SourceText {
  path: string;
  code: string;
}

/** A function to write a lesson about */
export interface LogicTarget {
  path: string;
  language: CodeLanguage;
  /** Empty for a script, which has no name */
  name: string;
  /** The class it belongs to, if it's a method */
  owner: string | null;
  kind: Facts['kind'];
  /** Where it is in the file, counted from 1 */
  start: number;
  end: number;
  /** Only the function, without the spaces that the whole of it is indented by */
  code: string;
  /** Surest first. The lines are those of `code`, counted from 1. */
  patterns: { id: PatternId; lines: number[] }[];
}

const MAX_FILE_LENGTH = 200_000;
const MIN_LINES = 5;
const MAX_LINES = 70;
/** Below this, a match is a hint and not enough to build a lesson on */
export const MIN_CONFIDENCE = 0.4;
const MAX_PATTERNS = 3;

/** Fetching, waiting and checking are in every project. What it does with the data is its own. */
const PLUMBING = new Set<PatternId>(['async-steps', 'guard-clauses', 'events', 'error-handling', 'missing-values']);

/** Code that nobody working on the project wrote, or that isn't about what the project does */
const NOT_THEIRS =
  /(^|\/)(node_modules|vendor|third_party|dist|build|out|coverage|public|static|assets|migrations?|generated|__generated__|__pycache__|\.\w[^/]*|(__)?tests?(__)?|specs?|e2e|__mocks__|fixtures|examples?|stories|components\/ui|venv|env|site-packages)\//i;
const NOT_LOGIC = /(\.(min|bundle|test|spec|stories|config|generated|gen|pb)\.\w+$|(^|\/)(conftest|setup|manage|test_[^/]*|[^/]*_test)\.\w+$|[-.]d\.ts$)/i;

export function isOwnCode(path: string): boolean {
  return languageOf(path) !== null && !NOT_THEIRS.test(path) && !NOT_LOGIC.test(path);
}

/**
 * The functions worth a lesson, best first. Different ideas come before more of the same,
 * so a project full of API routes doesn't become ten lessons about waiting for things.
 */
export async function findLogic(files: Iterable<SourceText>, limit = 12): Promise<LogicTarget[]> {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  let read = 0;
  for (const { path, code } of files) {
    const language = languageOf(path);
    if (!language || code.length > MAX_FILE_LENGTH || isGenerated(code)) continue;
    // Reading a lot of files shouldn't keep everyone else waiting
    if (++read % 25 === 0) await new Promise((resolve) => setImmediate(resolve));

    for (const candidate of await readCandidates(path, code, language)) {
      const same = candidate.target.code.replace(/\s+/g, '');
      if (!seen.has(same)) candidates.push(candidate);
      seen.add(same);
    }
  }
  return pickVaried(candidates, limit);
}

interface Candidate {
  target: LogicTarget;
  score: number;
}

async function readCandidates(path: string, code: string, language: CodeLanguage): Promise<Candidate[]> {
  try {
    return await withTree(code, language, (root) => {
      const all = readFunctions(root, language).flatMap((facts) => {
        const matches = detectPatterns(facts).filter((m) => m.confidence >= MIN_CONFIDENCE);
        const score = scoreOf(facts, matches);
        return score > 0 ? [{ target: toTarget(path, language, facts, matches), score }] : [];
      });
      // A class and its methods would be two lessons about the same lines
      return all.filter(({ target, score }) =>
        all.every((other) => other.target === target || !overlaps(other.target, target) || other.score < score || (other.score === score && other.target.start > target.start)),
      );
    });
  } catch {
    // One unreadable file is no reason to stop
    return [];
  }
}

function scoreOf(facts: Facts, matches: Match[]): number {
  const length = facts.end - facts.start + 1;
  if (!matches[0] || facts.isComponent || length < MIN_LINES || length > MAX_LINES) return 0;
  // A second idea makes a function more interesting, up to a point
  const interest = matches[0].confidence + 0.15 * Math.min(2, matches.length - 1);
  // Short enough to take in, long enough to have something in it
  const size = length < 8 ? 0.8 : length <= 40 ? 1 : 1 - (length - 40) / 75;
  return interest * size * (matches.every((m) => PLUMBING.has(m.pattern)) ? 0.7 : 1);
}

export function toTarget(path: string, language: CodeLanguage, facts: Facts, matches: Match[]): LogicTarget {
  const { name, owner, kind, start, end } = facts;
  return {
    path, language, name, owner, kind, start, end,
    code: dedent(facts.text),
    patterns: matches.slice(0, MAX_PATTERNS).map((m) => ({ id: m.pattern, lines: m.lines.map((line) => line - start + 1) })),
  };
}

function pickVaried(candidates: Candidate[], limit: number): LogicTarget[] {
  const picked: LogicTarget[] = [];
  const left = [...candidates];
  const ideas = new Map<PatternId, number>();
  const files = new Map<string, number>();
  const worth = ({ target, score }: Candidate) =>
    score * 0.45 ** (ideas.get(target.patterns[0]!.id) ?? 0) * 0.8 ** (files.get(target.path) ?? 0);

  while (picked.length < limit && left.length) {
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    // More of the same, and not very good at that
    if (worth(best) < 0.08) break;
    left.splice(left.indexOf(best), 1);
    picked.push(best.target);
    const [first] = best.target.patterns;
    ideas.set(first!.id, (ideas.get(first!.id) ?? 0) + 1);
    files.set(best.target.path, (files.get(best.target.path) ?? 0) + 1);
  }
  return picked;
}

export function overlaps(a: Pick<LogicTarget, 'start' | 'end'>, b: Pick<LogicTarget, 'start' | 'end'>): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** Minified or generated code has lines nobody would write by hand */
function isGenerated(code: string): boolean {
  if (/@generated|auto-?generated|do not edit/i.test(code.slice(0, 400))) return true;
  const lines = code.split('\n');
  return code.length / lines.length > 200;
}

/** The first line of a function starts right at it, so only the others show how far in it was */
export function dedent(text: string): string {
  const lines = text.split('\n');
  const indents = lines.slice(1).filter((line) => line.trim()).map((line) => /^\s*/.exec(line)![0].length);
  const by = indents.length ? Math.min(...indents) : 0;
  return lines.map((line, i) => (i === 0 ? line : line.slice(by))).join('\n').trimEnd();
}
