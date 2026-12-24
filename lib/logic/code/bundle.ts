/**
 * Takes a function out of its file so that it can be run by itself, along with whatever
 * it uses from the same file. That only works for functions that don't need anything
 * else, such as a database or the page.
 */

import { ts } from 'ts-morph';
import type { LogicTarget } from './select';

export interface Bundle {
  code: string;
  language: 'typescript' | 'javascript';
  /** What to call */
  name: string;
}

const MAX_LINES = 90;

/** What the sandbox has (run/prelude.ts) */
const AVAILABLE = new Set([
  'Array', 'ArrayBuffer', 'BigInt', 'Boolean', 'DataView', 'Date', 'Error', 'EvalError', 'Float32Array', 'Float64Array',
  'Infinity', 'Int16Array', 'Int32Array', 'Int8Array', 'JSON', 'Map', 'Math', 'NaN', 'Number', 'Object', 'Promise', 'Proxy',
  'RangeError', 'ReferenceError', 'Reflect', 'RegExp', 'Set', 'String', 'Symbol', 'SyntaxError', 'TypeError', 'URIError',
  'Uint16Array', 'Uint32Array', 'Uint8Array', 'WeakMap', 'WeakSet', 'arguments', 'clearInterval', 'clearTimeout', 'console',
  'decodeURI', 'decodeURIComponent', 'encodeURI', 'encodeURIComponent', 'globalThis', 'isFinite', 'isNaN', 'parseFloat',
  'parseInt', 'setInterval', 'setTimeout', 'structuredClone', 'undefined',
]);

/** Null if the function needs something from outside its file, or is part of something bigger. */
export function bundle(source: string, target: LogicTarget): Bundle | null {
  if (target.language !== 'javascript' && target.language !== 'typescript' && target.language !== 'tsx') return null;
  if (!target.name || target.kind === 'script') return null;

  const file = ts.createSourceFile(target.language === 'typescript' ? 'code.ts' : 'code.tsx', source, ts.ScriptTarget.ES2022, true);
  const own = new Map<string, ts.Statement>();
  for (const statement of file.statements) {
    for (const name of namesDeclaredBy(statement)) own.set(name, statement);
  }
  // A method only makes sense with the rest of its class
  const name = target.owner ?? target.name;
  const start = own.get(name) ?? findFunction(file, target);
  if (!start) return null;

  const needed = new Set<ts.Node>();
  const queue: ts.Node[] = [start];
  for (let node = queue.pop(); node; node = queue.pop()) {
    if (needed.has(node)) continue;
    needed.add(node);
    const outside = namesFromOutside(node);
    if (!outside) return null;
    for (const used of outside) {
      const declaration = own.get(used);
      if (declaration) queue.push(declaration);
      else if (!AVAILABLE.has(used)) return null;
    }
  }

  const code = [...needed]
    .sort((a, b) => a.pos - b.pos)
    .map((node) => withoutExport(node.getText(file)))
    .join('\n\n');
  if (code.split('\n').length > MAX_LINES) return null;
  return { code, language: target.language === 'javascript' ? 'javascript' : 'typescript', name };
}

function namesDeclaredBy(statement: ts.Statement): string[] {
  if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.flatMap((d) => bindingNames(d.name));
  if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) && statement.name) {
    return [statement.name.text];
  }
  return [];
}

function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : bindingNames(element.name)));
}

/** A function that is declared inside another one, such as `handleSubmit` in a component */
function findFunction(file: ts.SourceFile, target: LogicTarget): ts.Node | null {
  let found: ts.Node | null = null;
  const visit = (node: ts.Node) => {
    if (found) return;
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    if (line === target.start && (ts.isFunctionDeclaration(node) || ts.isVariableStatement(node)) && namesDeclaredBy(node).includes(target.name)) {
      found = node;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The names a piece of code uses but doesn't declare. Null if it has something that can't run alone. */
function namesFromOutside(root: ts.Node): Set<string> | null {
  const declared = new Set<string>();
  const used = new Set<string>();
  let cannotRun = false;

  const visit = (node: ts.Node): void => {
    // Types are gone by the time it runs
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node) || ts.isMetaProperty(node) || ts.isDecorator(node)) cannotRun = true;
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) cannotRun = true;

    if (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) bindingNames(node.name).forEach((name) => declared.add(name));
    else if ((ts.isFunctionLike(node) || ts.isClassLike(node) || ts.isEnumDeclaration(node)) && node.name && ts.isIdentifier(node.name)) declared.add(node.name.text);

    if (ts.isIdentifier(node) && isValue(node)) used.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(root);
  if (cannotRun) return null;
  return new Set([...used].filter((name) => !declared.has(name)));
}

/** Whether a name stands for a value, and not for a property, a label or a declaration */
function isValue(node: ts.Identifier): boolean {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent)) return parent.expression === node;
  if (ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent) || ts.isEnumMember(parent)) {
    return parent.name !== node;
  }
  if (ts.isBindingElement(parent)) return parent.initializer === node;
  if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return false;
  return true;
}

function withoutExport(text: string): string {
  return text.replace(/^export\s+(default\s+)?/, '');
}
