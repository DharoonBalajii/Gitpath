/**
 * Small, believable mistakes to make in a piece of code: `<` for `<=`, a forgotten `continue`,
 * a total that starts at 1. Running the code with one of them in it shows what the line was for,
 * and what someone would answer if they misread it.
 */

import { ts } from 'ts-morph';
import type { RunnableCode } from '../types';

export type EditKind =
  /** Where something starts or stops: `<` for `<=`, `n` for `n + 1`, starting at 1 instead of 0 */
  | 'boundary'
  /** A different operator or method */
  | 'swap'
  /** A line that was forgotten */
  | 'missing';

export interface Edit {
  kind: EditKind;
  line: number;
  /** The line as it was and as it is now, without the space in front. `after` is empty if the line is gone. */
  before: string;
  after: string;
  /** All of the code with the change made */
  code: string;
}

const BOUNDARIES: Partial<Record<ts.SyntaxKind, string>> = {
  [ts.SyntaxKind.LessThanToken]: '<=',
  [ts.SyntaxKind.LessThanEqualsToken]: '<',
  [ts.SyntaxKind.GreaterThanToken]: '>=',
  [ts.SyntaxKind.GreaterThanEqualsToken]: '>',
};

const OPERATORS: Partial<Record<ts.SyntaxKind, string>> = {
  [ts.SyntaxKind.EqualsEqualsEqualsToken]: '!==',
  [ts.SyntaxKind.ExclamationEqualsEqualsToken]: '===',
  [ts.SyntaxKind.AmpersandAmpersandToken]: '||',
  [ts.SyntaxKind.BarBarToken]: '&&',
  [ts.SyntaxKind.PlusEqualsToken]: '=',
  [ts.SyntaxKind.MinusEqualsToken]: '+=',
  [ts.SyntaxKind.MinusToken]: '+',
};

const METHODS: Record<string, string> = {
  push: 'unshift', unshift: 'push', pop: 'shift', shift: 'pop',
  max: 'min', min: 'max', some: 'every', every: 'some', floor: 'ceil', ceil: 'floor',
};

export function possibleEdits(code: string, language: RunnableCode['language'] = 'typescript'): Edit[] {
  const file = ts.createSourceFile(language === 'typescript' ? 'code.ts' : 'code.js', code, ts.ScriptTarget.ES2022, true);
  const lines = code.split('\n');
  const lineAt = (position: number) => file.getLineAndCharacterOfPosition(position).line;
  const found = new Map<string, Edit>();

  const change = (kind: EditKind, start: number, end: number, text: string) => {
    const line = lineAt(start);
    if (line !== lineAt(end)) return;
    const edited = code.slice(0, start) + text + code.slice(end);
    if (edited === code || found.has(edited)) return;
    found.set(edited, {
      kind,
      line: line + 1,
      before: lines[line]!.trim(),
      after: edited.split('\n')[line]!.trim(),
      code: edited,
    });
  };

  const visit = (node: ts.Node, inFunction: boolean) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    const start = node.getStart(file);

    if (inFunction) {
      if (ts.isBinaryExpression(node)) {
        const operator = node.operatorToken;
        const boundary = BOUNDARIES[operator.kind];
        if (boundary) change('boundary', operator.getStart(file), operator.end, boundary);
        const other = OPERATORS[operator.kind];
        if (other) change('swap', operator.getStart(file), operator.end, other);
        // Off by one: `n + 1` and `n - 1` become `n`
        const isStep = operator.kind === ts.SyntaxKind.PlusToken || operator.kind === ts.SyntaxKind.MinusToken;
        if (isStep && node.right.getText(file) === '1') change('boundary', node.left.end, node.right.end, '');
      }
      if (ts.isVariableDeclaration(node) && node.initializer && ts.isNumericLiteral(node.initializer)) {
        const { initializer } = node;
        if (initializer.text === '0' || initializer.text === '1') {
          change('boundary', initializer.getStart(file), initializer.end, initializer.text === '0' ? '1' : '0');
        }
      }
      if (ts.isPropertyAccessExpression(node) && ts.isCallExpression(node.parent) && node.parent.expression === node) {
        const other = Object.hasOwn(METHODS, node.name.text) ? METHODS[node.name.text] : undefined;
        if (other) change('swap', node.name.getStart(file), node.name.end, other);
      }
      // Lines that could be forgotten altogether
      if (canBeForgotten(node)) change('missing', start, node.end, '');
    }
    const goesIn = inFunction || ts.isFunctionLike(node);
    ts.forEachChild(node, (child) => visit(child, goesIn));
  };
  visit(file, false);

  return [...found.values()].sort((a, b) => a.line - b.line);
}

/** Whether a statement takes up lines of its own, and the code still makes sense without it */
function canBeForgotten(node: ts.Node): boolean {
  if (!ts.isStatement(node) || !ts.isBlock(node.parent)) return false;
  if (ts.isBreakStatement(node) || ts.isContinueStatement(node)) return true;
  if (ts.isExpressionStatement(node)) return !ts.isStringLiteral(node.expression);
  // `if (…) return x;` or `if (…) continue;`
  return ts.isIfStatement(node) && !node.elseStatement && !ts.isBlock(node.thenStatement);
}
