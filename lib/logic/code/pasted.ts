/**
 * Finds what to explain in code that someone pasted in. They chose it themselves, so unlike in
 * a repository (select.ts) it doesn't have to show an idea that is recognised.
 */

import { detectPatterns } from './detect';
import { readFunctions } from './facts';
import { withTree, type CodeLanguage, type Node } from './parser';
import { MIN_CONFIDENCE, overlaps, toTarget, type LogicTarget } from './select';

const MAX_FUNCTIONS = 4;
/** Longer than this is more than one lesson can explain */
export const MAX_PASTED_LINES = 120;

const FILE_ENDINGS: Record<CodeLanguage, string> = { javascript: 'js', typescript: 'ts', tsx: 'tsx', python: 'py', java: 'java', go: 'go' };

export type Pasted =
  | { ok: true; language: CodeLanguage; targets: LogicTarget[] }
  /** It isn't code, or not in a language that we can read */
  | { ok: false; reason: 'unreadable' }
  /** Every function in it is longer than a lesson can be */
  | { ok: false; reason: 'too-long' };

/** The code itself, if someone pasted the whole answer of an AI: that has ``` around the code and words around that. */
export function takeOutCode(text: string): string {
  const blocks = [...text.matchAll(/^ {0,3}```[^\n`]*\n([^]*?)^ {0,3}```/gm)].map(([, code]) => code!);
  return blocks.length ? blocks.reduce((a, b) => (b.length > a.length ? b : a)) : text;
}

export async function readPasted(code: string, chosen: CodeLanguage | null): Promise<Pasted> {
  const understood = await understand(code, chosen ? [chosen] : LANGUAGES);
  if (!understood) return { ok: false, reason: 'unreadable' };
  const { language, source } = understood;

  const all = await withTree(source, language, (root) =>
    readFunctions(root, language).map((facts) => {
      const matches = detectPatterns(facts).filter((m) => m.confidence >= MIN_CONFIDENCE);
      return { facts, target: toTarget(`pasted.${FILE_ENDINGS[language]}`, language, facts, matches), sureness: matches[0]?.confidence ?? 0 };
    }),
  );
  const fitting = all.filter(({ target }) => target.end - target.start < MAX_PASTED_LINES && target.code.trim());
  if (!fitting.length) return { ok: false, reason: all.some((f) => f.target.code.trim()) ? 'too-long' : 'unreadable' };

  // A component is mostly a container for the functions in it, so those are better if it has any
  fitting.sort(
    (a, b) => Number(a.facts.isComponent) - Number(b.facts.isComponent) || b.sureness - a.sureness || b.target.code.length - a.target.code.length,
  );
  const targets: LogicTarget[] = [];
  for (const { target } of fitting) {
    if (targets.length < MAX_FUNCTIONS && !targets.some((t) => overlaps(t, target))) targets.push(target);
  }
  return { ok: true, language, targets: targets.sort((a, b) => a.start - b.start) };
}

/** From common to rare. When two can read it equally well, the first one wins. */
const LANGUAGES: CodeLanguage[] = ['javascript', 'typescript', 'tsx', 'python', 'java', 'go'];

interface Understood {
  language: CodeLanguage;
  /** What the parser has to be given. The lines are the same as in the code. */
  source: string;
}

/** The language that can read it with the fewest mistakes, or null if none of them makes sense of it. */
async function understand(code: string, languages: CodeLanguage[]): Promise<Understood | null> {
  const length = code.trim().length;
  let best: Understood | null = null;
  let fewest = Infinity;
  for (const language of languages) {
    for (const source of waysToRead(code, language)) {
      const { mistakes, acts, hasFunction } = await withTree(source, language, readThrough);
      // A sentence can look a lot like a script. Hardly any looks like a function.
      if (!acts || mistakes >= length * (hasFunction ? 0.25 : 0.1)) continue;
      if (mistakes < fewest) [best, fewest] = [{ language, source }, mistakes];
      if (fewest === 0) return best;
    }
  }
  return best;
}

export async function guessLanguage(code: string): Promise<CodeLanguage | null> {
  return (await understand(code, LANGUAGES))?.language ?? null;
}

/** `async save(item) {`, which only means something inside a class */
const LONE_METHOD = /^\s*(?:(?:public|private|protected|static|async|override|get|set)\s+)*(?!(?:if|for|while|switch|with|catch|function|return)\b)#?[\w$]+\s*[(<]/;

function waysToRead(code: string, language: CodeLanguage): string[] {
  const needsClass = language !== 'python' && language !== 'java' && language !== 'go' && LONE_METHOD.test(code);
  // On the same line, so that everything stays on the line where people see it
  return needsClass ? [`(class { ${code}\n})`, code] : [code];
}

const FUNCTION = /^(function|generator_function|arrow_function|method_(definition|declaration)|constructor_declaration|lambda|func_literal)/;
/** Text without any of these only names things, like a sentence, a list of settings or a web page */
const ACTION =
  /^(call|method_invocation|new_expression|object_creation|assignment_(expression|statement)|augmented_assignment|update_expression|(inc|dec)_statement|short_var_declaration|(return|if|for|for_in|for_each|enhanced_for|while|do|switch|throw|raise|try)_statement|list_comprehension)/;

interface Reading {
  /** How much of it couldn't be read, in characters */
  mistakes: number;
  /** Whether there's anything in it that a computer could do */
  acts: boolean;
  hasFunction: boolean;
}

function readThrough(root: Node): Reading {
  const reading: Reading = { mistakes: 0, acts: false, hasFunction: false };
  const visit = (node: Node) => {
    if (node.type === 'ERROR') {
      reading.mistakes += Math.max(1, node.text.length);
      return;
    }
    if (node.isMissing) reading.mistakes++;
    if (FUNCTION.test(node.type)) reading.hasFunction = true;
    if (reading.hasFunction || ACTION.test(node.type) || givesValue(node)) reading.acts = true;
    // Everything that matters is known once it does something and has no mistakes left to count
    if (node.hasError || !reading.hasFunction) node.children.forEach(visit);
  };
  visit(root);
  return reading;
}

/** `name = value`. Without the value, two words in a row are a declaration in some languages. */
function givesValue(node: Node): boolean {
  if (node.type === 'assignment') return node.childForFieldName('right') !== null;
  return /^(variable_declarator|var_spec|const_spec)$/.test(node.type) && node.childForFieldName('value') !== null;
}
