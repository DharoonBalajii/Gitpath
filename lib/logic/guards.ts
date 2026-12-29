/**
 * Lines that keep something from going wrong, such as the check of who a note belongs to.
 * As long as all goes well they seem to do nothing, so to see what one is for, take it out.
 */

import { ts } from 'ts-morph';
import { detectPatterns } from './code/detect';
import { readFunctions } from './code/facts';
import { withTree } from './code/parser';
import { patternById } from './patterns/catalogue';
import type { Edit } from './run/edits';
import type { RunnableCode } from './types';

/** A longer one is a part of the code in its own right, and not a check */
const MAX_LINES = 4;

/** The code without each of its guards, one at a time. The surest one comes first. */
export async function withoutGuards({ code, language }: Pick<RunnableCode, 'code' | 'language'>): Promise<Edit[]> {
  const matches = await withTree(code, language, (root) => readFunctions(root, language).flatMap(detectPatterns));
  const guards = matches.filter((m) => patternById(m.pattern).family === 'apps').sort((a, b) => b.confidence - a.confidence);
  const file = ts.createSourceFile(language === 'typescript' ? 'code.ts' : 'code.js', code, ts.ScriptTarget.ES2022, true);
  return [...new Set(guards.flatMap((m) => m.lines))].flatMap((line) => without(file, line) ?? []);
}

/** The code without what starts on this line, or null if the rest needs it */
function without(file: ts.SourceFile, line: number): Edit | null {
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1;
  const find = (node: ts.Node): ts.Statement | undefined =>
    ts.isStatement(node) && !ts.isBlock(node) && lineOf(node.getStart(file)) === line ? node : ts.forEachChild(node, find);
  const statement = find(file);
  if (!statement) return null;

  const start = statement.getStart(file);
  const to = lineOf(statement.end);
  const isCheck = ts.isIfStatement(statement) && !statement.elseStatement;
  // Without the line that makes a variable, there would only be an error wherever it's used
  if (isCheck ? to - line >= MAX_LINES : !ts.isExpressionStatement(statement) || to > line) return null;
  return {
    kind: 'missing',
    line,
    to,
    before: isCheck && to > line ? `if (${statement.expression.getText(file)})` : statement.getText(file),
    after: '',
    // All other lines keep their numbers
    code: file.text.slice(0, start) + '\n'.repeat(to - line) + file.text.slice(statement.end),
  };
}
