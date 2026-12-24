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
  | 'missing'
  /** Something left out or mixed up: an `await`, a copy of a list, the order of a sort */
  | 'slip'
  /** A check that comes out the other way: `!done` for `done`, `>` for `<` */
  | 'opposite'
  /** One more or one less. Hardly ever what someone meant, but it can make up for a mistake in another line. */
  | 'nudge';

export interface Edit {
  kind: EditKind;
  line: number;
  /** The last line, if it takes up more than one */
  to?: number;
  /** The line as it was and as it is now, without the space in front. `after` is empty if the line is gone. */
  before: string;
  after: string;
  /** All of the code with the change made */
  code: string;
  /** What it would mean for the people who use the app */
  meaning?: string;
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

export function possibleEdits(
  code: string,
  language: RunnableCode['language'] = 'typescript',
  kinds: readonly EditKind[] = ['boundary', 'swap', 'missing'],
): Edit[] {
  const file = ts.createSourceFile(language === 'typescript' ? 'code.ts' : 'code.js', code, ts.ScriptTarget.ES2022, true);
  const lines = code.split('\n');
  const lineAt = (position: number) => file.getLineAndCharacterOfPosition(position).line;
  const found = new Map<string, Edit>();

  const change = (kind: EditKind, start: number, end: number, text: string) => {
    const line = lineAt(start);
    if (line !== lineAt(end) || !kinds.includes(kind)) return;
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
        if (isStep && node.right.getText(file) === '1') change('boundary', ...onlyPart(node, node.left, file));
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
      for (const slip of slipsIn(node, file)) change('slip', ...slip);
      const opposite = oppositeOf(node, file);
      if (opposite) change('opposite', ...opposite);
      if (isAmount(node)) for (const by of [' + 1', ' - 1']) change('nudge', node.end, node.end, by);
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

type Change = [start: number, end: number, text: string];

/** One part of something stays, without brackets that only the rest needed: `(page - 1) * size` becomes `page * size` */
function onlyPart(node: ts.Node, part: ts.Node, file: ts.SourceFile): Change {
  const { parent } = node;
  const isWhole = isName(part) || ts.isCallExpression(part) || ts.isElementAccessExpression(part);
  const around = ts.isParenthesizedExpression(parent) && isWhole ? parent : node;
  const start = around.getStart(file);
  // `return(page - 1)` still needs them
  if (around !== node && /\w/.test(file.text[start - 1] ?? '')) return [node.getStart(file), node.end, part.getText(file)];

  const standsAlone =
    ts.isReturnStatement(parent) || ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isIfStatement(parent) ||
    ts.isArrowFunction(parent) || ts.isArrayLiteralExpression(parent) || (ts.isCallExpression(parent) && parent.expression !== node) ||
    (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken);
  const inner = standsAlone && ts.isParenthesizedExpression(part) ? part.expression : part;
  return [start, around.end, inner.getText(file)];
}

/* ── Slips ─────────────────────────────────────────────────────────── */

const MIXED_UP: Record<string, string> = {
  keys: 'values', values: 'keys', startsWith: 'endsWith', endsWith: 'startsWith',
  toUpperCase: 'toLowerCase', toLowerCase: 'toUpperCase', round: 'floor', find: 'filter',
};

/** What these give back is the same sort of thing as what they were called on */
const TIDIES = /^(filter|map|slice|sort|toSorted|reverse|toReversed|concat|trim|toLowerCase|toUpperCase|replace|replaceAll)$/;
const ASKS = /^(filter|find|findIndex|some|every)$/;

function slipsIn(node: ts.Node, file: ts.SourceFile): Change[] {
  const text = (n: ts.Node) => n.getText(file);
  const put = (by: string, at: ts.Node = node): Change => [at.getStart(file), at.end, by];
  /** Two things trade places, and what's between them stays */
  const trade = (a: ts.Node, b: ts.Node): Change => [
    a.getStart(file), b.end, text(b) + file.text.slice(a.end, b.getStart(file)) + text(a),
  ];

  if (ts.isAwaitExpression(node)) return [onlyPart(node, node.expression, file)];

  // A list where its items should be, or the list itself instead of a copy
  if (ts.isSpreadElement(node) && ts.isCallExpression(node.parent)) return [put(text(node.expression))];
  if (ts.isArrayLiteralExpression(node)) {
    const [only, ...more] = node.elements;
    return only && !more.length && ts.isSpreadElement(only) ? [put(text(only.expression))] : [];
  }
  // `{ ...old, ...changes }`: the last one wins
  if (ts.isObjectLiteralExpression(node)) {
    const [first] = node.properties;
    const last = node.properties.at(-1);
    return first && last && first !== last && ts.isSpreadAssignment(first) ? [trade(first, last)] : [];
  }
  if (ts.isConditionalExpression(node)) {
    return isPlain(node.whenTrue) && isPlain(node.whenFalse) ? [trade(node.whenTrue, node.whenFalse)] : [];
  }
  // Row and column mixed up: `grid[c][r]`
  if (ts.isElementAccessExpression(node) && ts.isElementAccessExpression(node.expression)) {
    return [trade(node.expression.argumentExpression, node.argumentExpression)];
  }

  if (ts.isBinaryExpression(node)) {
    const { left, right, operatorToken } = node;
    // Biggest first instead of smallest first
    if (operatorToken.kind === ts.SyntaxKind.MinusToken) return isMirrored(node, text(left), text(right)) ? [trade(left, right)] : [];
    // Only the price, without how many
    if (operatorToken.kind === ts.SyntaxKind.AsteriskToken) return isName(left) && isName(right) ? [put(text(left))] : [];
    // New text goes behind what's there instead of in front of it
    if (operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isBinaryExpression(right) && right.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      return [text(right.left), text(right.right)].includes(text(left)) ? [trade(right.left, right.right)] : [];
    }
    return [];
  }

  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const { expression: on, name } = node.expression;
    const [first, second] = node.arguments;
    if (name.text === 'localeCompare' && first && isMirrored(node, text(on), text(first))) return [trade(on, first)];
    if (name.text === 'set' && first && second && isName(first) && isName(second)) return [trade(first, second)];
    const other = Object.hasOwn(MIXED_UP, name.text) ? MIXED_UP[name.text] : undefined;
    // Nobody writes `keys.map((key) => key)`
    const isAllThereIs = ts.isArrowFunction(node.parent) && ts.isIdentifier(on);
    return [...(other ? [put(other, name)] : []), ...(!first && !isAllThereIs && TIDIES.test(name.text) ? [onlyPart(node, on, file)] : [])];
  }
  // Called right away instead of later
  if (ts.isArrowFunction(node) && !node.parameters.length && ts.isCallExpression(node.body)) {
    return ts.isCallExpression(node.parent) && /^set(Timeout|Interval)$/.test(text(node.parent.expression)) ? [put(text(node.body))] : [];
  }
  if (ts.isNumericLiteral(node)) return startsCounting(node) ? [put(node.text === '0' ? '1' : '0')] : [];
  if (ts.isIdentifier(node)) {
    const from = madeFrom(node);
    return from ? [put(from)] : [];
  }
  return [];
}

const FLIPPED: Partial<Record<ts.SyntaxKind, string>> = {
  [ts.SyntaxKind.LessThanToken]: '>',
  [ts.SyntaxKind.LessThanEqualsToken]: '>=',
  [ts.SyntaxKind.GreaterThanToken]: '<',
  [ts.SyntaxKind.GreaterThanEqualsToken]: '<=',
};

function oppositeOf(node: ts.Node, file: ts.SourceFile): Change | null {
  const start = node.getStart(file);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) return onlyPart(node, node.operand, file);
  if (isYesOrNo(node)) return [start, start, '!'];
  if (!ts.isBinaryExpression(node) || isLoopCheck(node)) return null;
  const { operatorToken } = node;
  const flipped = FLIPPED[operatorToken.kind];
  return flipped ? [operatorToken.getStart(file), operatorToken.end, flipped] : null;
}

function isName(node: ts.Node): boolean {
  return ts.isIdentifier(node) || ts.isPropertyAccessExpression(node);
}

/** A number, a piece of text, or yes or no */
function isPlain(node: ts.Node): boolean {
  return ts.isLiteralExpression(node) || ts.isPrefixUnaryExpression(node) || node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword;
}

/** Whether code decides something by this alone, as in `if (done)` or `tasks.filter((t) => t.done)` */
function isYesOrNo(node: ts.Node): boolean {
  if (!isName(node) && !ts.isElementAccessExpression(node) && !ts.isCallExpression(node)) return false;
  const { parent } = node;
  if (ts.isIfStatement(parent)) return parent.expression === node;
  if (!ts.isArrowFunction(parent) || parent.body !== node) return false;
  const call = parent.parent;
  return ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) && ASKS.test(call.expression.name.text);
}

function isLoopCheck(node: ts.Node): boolean {
  let top = node;
  while (ts.isBinaryExpression(top.parent) || ts.isParenthesizedExpression(top.parent)) top = top.parent;
  return ts.isForStatement(top.parent) || ts.isWhileStatement(top.parent) || ts.isDoStatement(top.parent);
}

/** Whether two sides are the same but for whose they are: `a.due` and `b.due`, in a function of `a` and `b` */
function isMirrored(node: ts.Node, left: string, right: string): boolean {
  const maker = ts.findAncestor(node, ts.isFunctionLike);
  const [a, b, ...more] = maker?.parameters.map((p) => p.name) ?? [];
  if (!a || !b || more.length || !ts.isIdentifier(a) || !ts.isIdentifier(b)) return false;
  return left !== right && left.replace(new RegExp(`\\b${a.text}\\b`, 'g'), b.text) === right;
}

/** A 0 or 1 that says where to begin: `counts[x] ?? 0`, `items[0]`, `text.slice(1)`, `reduce(…, 0)` */
function startsCounting(node: ts.NumericLiteral): boolean {
  if (node.text !== '0' && node.text !== '1') return false;
  const { parent } = node;
  if (ts.isElementAccessExpression(parent)) return parent.argumentExpression === node;
  if (ts.isBinaryExpression(parent)) {
    return parent.right === node && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(parent.operatorToken.kind);
  }
  if (!ts.isCallExpression(parent) || !ts.isPropertyAccessExpression(parent.expression)) return false;
  const method = parent.expression.name.text;
  return method === 'reduce' ? parent.arguments[1] === node : /^(slice|substring|charAt|at)$/.test(method) && parent.arguments[0] === node;
}

/**
 * For the use of something that was cleaned up or picked out, what it was made from:
 * `items` for the `cheap` in `cheap.map(…)`, after `const cheap = items.filter(…)`.
 */
function madeFrom(node: ts.Identifier): string | null {
  const { parent } = node;
  const isUsed =
    (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
    (ts.isCallExpression(parent) && parent.arguments.includes(node)) ||
    (ts.isForOfStatement(parent) && parent.expression === node) ||
    ts.isReturnStatement(parent);
  if (!isUsed) return null;
  for (let at: ts.Node = node; at.parent; at = at.parent) {
    const { parent: around } = at;
    if (!ts.isBlock(around) && !ts.isSourceFile(around)) continue;
    const before = around.statements.slice(0, around.statements.indexOf(at as ts.Statement)).filter(ts.isVariableStatement);
    const made = before.flatMap((s) => s.declarationList.declarations).find((d) => ts.isIdentifier(d.name) && d.name.text === node.text);
    if (made) return made.initializer ? rootOf(made.initializer) : null;
  }
  return null;
}

function rootOf(made: ts.Expression): string | null {
  let node = made;
  while (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && TIDIES.test(node.expression.name.text)) node = node.expression.expression;
  if (ts.isArrayLiteralExpression(node)) {
    const [only, ...more] = node.elements;
    if (only && !more.length && ts.isSpreadElement(only)) node = only.expression;
  }
  return ts.isIdentifier(node) ? node.text : null;
}

/** Whether something is used as a whole: an index, a side of a comparison, what is given or returned */
function isAmount(node: ts.Node): boolean {
  if (!isName(node) && !ts.isCallExpression(node) && !ts.isNumericLiteral(node)) return false;
  const { parent } = node;
  if (ts.isBinaryExpression(parent)) return parent.right === node || BOUNDARIES[parent.operatorToken.kind] !== undefined;
  if (ts.isElementAccessExpression(parent)) return parent.argumentExpression === node;
  if (ts.isCallExpression(parent)) return parent.arguments.includes(node as ts.Expression);
  return ts.isReturnStatement(parent) || (ts.isVariableDeclaration(parent) && parent.initializer === node);
}
