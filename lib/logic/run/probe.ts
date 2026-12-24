/**
 * Puts probes in code so it can be followed step by step.
 *
 * Every function, line, condition, loop and return gets a call to `__probe` (see prelude.ts),
 * which notes what ran and which variables changed. What the code does stays the same.
 * Line numbers in the probes are those of the code as it was written.
 */

import { ts } from 'ts-morph';
import type { RunnableCode } from '../types';

const f = ts.factory;

/**
 * Throws if the code can't be read as JavaScript or TypeScript.
 * With `withStarts`, the trace also says when each line starts, and not only when it's done, and who called whom.
 */
export function addProbes(code: string, language: RunnableCode['language'] = 'typescript', withStarts = false): string {
  const { outputText, diagnostics = [] } = ts.transpileModule(code, {
    fileName: language === 'typescript' ? 'code.ts' : 'code.js',
    reportDiagnostics: true,
    transformers: { before: [probeTransformer(withStarts)] },
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      removeComments: true,
      allowJs: true,
      isolatedModules: true,
      // Plain fields, so that code from before and after class fields behaves the same
      useDefineForClassFields: true,
    },
  });
  const problem = diagnostics.find((d) => d.category === ts.DiagnosticCategory.Error);
  if (problem) throw new SyntaxError(ts.flattenDiagnosticMessageText(problem.messageText, ' '));
  // TypeScript adds this so that a file without imports still counts as a module
  return outputText.replace(/^export \{\};\s*$/m, '');
}

export function makeRunnable(code: string, language: RunnableCode['language'] = 'typescript'): RunnableCode {
  return { code, language, probed: addProbes(code, language) };
}

/** A function being probed */
interface Frame {
  /** What the probes call it: a variable that holds this call's number, or 0 outside any function */
  id: ts.Expression;
  /** Names that can be looked at from here, innermost last */
  scopes: string[][];
  /** Names from outside the function that it uses */
  borrowed: string[];
  hasThis: boolean;
  /** One like `x => x > 2`, without a call of its own. Its steps belong to the function around it. */
  isSmall: boolean;
}

const probeTransformer = (withStarts: boolean): ts.TransformerFactory<ts.SourceFile> => (context) => (file) => {
  const lineOf = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  /** The variables, not functions, that the code declares outside any function */
  const topNames = file.statements.flatMap((s) => (ts.isVariableStatement(s) ? declaredNames(s) : []));
  let frame: Frame = { id: f.createNumericLiteral(0), scopes: [], borrowed: [], hasThis: false, isSmall: false };
  let frames = 0;

  /* ── Building probes ── */

  const probe = (name: string, ...args: ts.Expression[]) =>
    f.createCallExpression(f.createPropertyAccessExpression(f.createIdentifier('__probe'), name), undefined, args);

  /** `{ total: () => total, … }`, so that a variable that can't be read yet does no harm */
  const look = (names: Iterable<string> = visible()): ts.Expression => {
    const read = (name: string, value: ts.Expression) =>
      f.createPropertyAssignment(
        name,
        f.createArrowFunction(undefined, undefined, [], undefined, f.createToken(ts.SyntaxKind.EqualsGreaterThanToken), value),
      );
    const fields = [...new Set(names)].map((name) => read(name, f.createIdentifier(name)));
    if (frame.hasThis) fields.push(read('this', f.createThis()));
    return f.createObjectLiteralExpression(fields);
  };
  const visible = () => [...frame.borrowed, ...frame.scopes.flat()];
  const line = (node: ts.Node) => f.createNumericLiteral(lineOf(node));

  /** The call that a probe is for. It comes first in the probe, so it's also where to note that something starts. */
  const starting = (node: ts.Node, isPart = false): ts.Expression => {
    if (!withStarts) return frame.id;
    // What's inside an `if` or a loop has starts of its own
    const body = ts.isIfStatement(node) ? node.thenStatement : ts.isIterationStatement(node, false) ? node.statement : null;
    const last = file.getLineAndCharacterOfPosition(body?.getStart(file) ?? node.end).line + 1;
    return probe('start', frame.id, line(node), f.createNumericLiteral(last), isPart ? f.createTrue() : f.createFalse());
  };

  const check = (condition: ts.Expression, isPart = false) =>
    probe('check', starting(condition, isPart), line(condition), visit(condition), look());

  /* ── Scopes ── */

  const inScope = <T>(names: string[], body: () => T): T => {
    frame.scopes.push([...names]);
    try {
      return body();
    } finally {
      frame.scopes.pop();
    }
  };
  const declare = (names: string[]) => frame.scopes.at(-1)?.push(...names);

  /* ── Statements ── */

  /** The statements with a probe after each one that does something */
  const visitStatements = (statements: readonly ts.Statement[]): ts.Statement[] =>
    statements.flatMap((s) => [...(withStarts ? [f.createExpressionStatement(starting(s))] : []), ...withStep(s)]);

  const withStep = (statement: ts.Statement): ts.Statement[] => {
    const visited = visitNode(statement) as ts.Statement;
    if (ts.isVariableStatement(statement)) {
      declare(declaredNames(statement));
      // `let x;` on its own isn't worth stopping at
      if (statement.declarationList.declarations.every((d) => !d.initializer)) return [visited];
    } else if (!ts.isExpressionStatement(statement)) {
      if (!ts.isBreakStatement(statement) && !ts.isContinueStatement(statement)) return [visited];
      return [f.createExpressionStatement(probe('line', frame.id, line(statement), look())), visited];
    }
    return [visited, f.createExpressionStatement(probe('line', frame.id, line(statement), look()))];
  };

  const visitBody = (body: ts.Statement, names: string[] = [], first: ts.Statement[] = []): ts.Block =>
    inScope(names, () =>
      f.createBlock([...first, ...visitStatements(ts.isBlock(body) ? body.statements : [body])], true),
    );

  const visitForEach = (node: ts.ForOfStatement | ts.ForInStatement): ts.Statement => {
    const names = ts.isVariableDeclarationList(node.initializer) ? declaredNames(node.initializer) : [];
    const items = visit(node.expression);
    const body = inScope(names, () =>
      visitBody(node.statement, [], [f.createExpressionStatement(probe('each', starting(node), line(node), look()))]),
    );
    return ts.isForOfStatement(node)
      ? f.updateForOfStatement(node, node.awaitModifier, node.initializer, items, body)
      : f.updateForInStatement(node, node.initializer, items, body);
  };

  /* ── Functions ── */

  const inFrame = <T>(node: ts.FunctionLikeDeclaration, id: ts.Expression, hasThis: boolean, body: () => T): T => {
    const outer = frame;
    const own = new Set(node.parameters.flatMap((p) => bindingNames(p.name)));
    const around = new Set([...topNames, ...outer.scopes.flat(), ...outer.borrowed]);
    const used = usedNames(node);
    frame = {
      id,
      scopes: [[...own]],
      borrowed: [...around].filter((name) => used.has(name) && !own.has(name)),
      hasThis,
      isSmall: id === outer.id,
    };
    try {
      return body();
    } finally {
      frame = outer;
    }
  };

  /** Notes that the function was called and, however it ends, that it's over */
  const wrap = (node: ts.FunctionLikeDeclaration, body: ts.Block, hasThis: boolean): ts.Block => {
    const id = f.createIdentifier(`__call${++frames}`);
    return inFrame(node, id, hasThis, () => {
      const params = node.parameters.flatMap((p) => bindingNames(p.name));
      const enter = f.createVariableStatement(
        undefined,
        f.createVariableDeclarationList(
          [
            f.createVariableDeclaration(
              id,
              undefined,
              undefined,
              probe('enter', line(node), f.createStringLiteral(functionName(node)), look([...params, ...frame.borrowed])),
            ),
          ],
          ts.NodeFlags.Const,
        ),
      );
      const inner = f.createBlock(visitStatements(body.statements), true);
      const leave = f.createBlock([f.createExpressionStatement(probe('leave', id))]);
      return f.createBlock([enter, f.createTryStatement(inner, undefined, leave)], true);
    });
  };

  const visitArrow = (node: ts.ArrowFunction): ts.Expression => {
    const params = node.parameters.map((p) => visit(p));
    const { body } = node;
    const update = (newBody: ts.ConciseBody) =>
      f.updateArrowFunction(node, node.modifiers, node.typeParameters, params, node.type, node.equalsGreaterThanToken, newBody);
    if (ts.isBlock(body)) return update(wrap(node, body, false));

    const isFunction = ts.isArrowFunction(body) || ts.isFunctionExpression(body);
    // A named function gets steps of its own. So does one that makes another function.
    if (!isCallback(node) || isFunction) {
      const block = ts.setTextRange(f.createBlock([ts.setTextRange(f.createReturnStatement(body), body)], true), body);
      return update(wrap(node, block, false));
    }
    // One like `x => x > 2`, handed to another function, is a single step
    const outerId = frame.id;
    return update(
      inFrame(node, outerId, false, () => {
        const own = frame.scopes.flat();
        return f.createParenthesizedExpression(
          probe('callback', starting(body, true), line(body), f.createStringLiteral(shorten(node.getText(file))), visit(body), look(own)),
        );
      }),
    );
  };

  /* ── Everything ── */

  const visit = <T extends ts.Node>(node: T): T => visitNode(node) as T;

  function visitNode(node: ts.Node): ts.Node {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return f.createEmptyStatement();
    }
    if (ts.isExportAssignment(node)) return f.createExpressionStatement(visit(node.expression));

    if (ts.isVariableStatement(node)) {
      return f.updateVariableStatement(node, withoutExport(node.modifiers), visit(node.declarationList));
    }
    if (ts.isFunctionDeclaration(node)) {
      if (!node.body) return f.createEmptyStatement();
      const name = node.name ?? f.createIdentifier('main');
      return f.updateFunctionDeclaration(
        node, withoutExport(node.modifiers), node.asteriskToken, name, node.typeParameters,
        node.parameters.map((p) => visit(p)), node.type, wrap(node, node.body, false),
      );
    }
    if (ts.isClassDeclaration(node)) {
      const visited = ts.visitEachChild(node, visitNode, context);
      return f.updateClassDeclaration(
        visited, withoutExport(visited.modifiers), visited.name, visited.typeParameters, visited.heritageClauses, visited.members,
      );
    }
    if (ts.isFunctionExpression(node)) {
      return f.updateFunctionExpression(
        node, node.modifiers, node.asteriskToken, node.name, node.typeParameters,
        node.parameters.map((p) => visit(p)), node.type, wrap(node, node.body, false),
      );
    }
    if (ts.isArrowFunction(node)) return visitArrow(node);
    if (ts.isMethodDeclaration(node) && node.body) {
      return f.updateMethodDeclaration(
        node, node.modifiers, node.asteriskToken, node.name, node.questionToken, node.typeParameters,
        node.parameters.map((p) => visit(p)), node.type, wrap(node, node.body, true),
      );
    }
    if (ts.isConstructorDeclaration(node) && node.body) {
      return f.updateConstructorDeclaration(node, node.modifiers, node.parameters.map((p) => visit(p)), wrap(node, node.body, true));
    }
    if (ts.isGetAccessorDeclaration(node) && node.body) {
      return f.updateGetAccessorDeclaration(node, node.modifiers, node.name, node.parameters, node.type, wrap(node, node.body, true));
    }
    if (ts.isSetAccessorDeclaration(node) && node.body) {
      return f.updateSetAccessorDeclaration(node, node.modifiers, node.name, node.parameters, wrap(node, node.body, true));
    }

    if (ts.isBlock(node)) return inScope([], () => f.updateBlock(node, visitStatements(node.statements)));
    if (ts.isIfStatement(node)) {
      return f.updateIfStatement(
        node,
        check(node.expression),
        visitBody(node.thenStatement),
        node.elseStatement && (ts.isIfStatement(node.elseStatement) ? visit(node.elseStatement) : visitBody(node.elseStatement)),
      );
    }
    if (ts.isForStatement(node)) {
      const { initializer } = node;
      const names = initializer && ts.isVariableDeclarationList(initializer) ? declaredNames(initializer) : [];
      return inScope(names, () =>
        f.updateForStatement(
          node,
          initializer && visit(initializer),
          node.condition && check(node.condition),
          node.incrementor && visit(node.incrementor),
          visitBody(node.statement),
        ),
      );
    }
    if (ts.isForOfStatement(node) || ts.isForInStatement(node)) return visitForEach(node);
    if (ts.isWhileStatement(node)) return f.updateWhileStatement(node, check(node.expression), visitBody(node.statement));
    if (ts.isDoStatement(node)) return f.updateDoStatement(node, visitBody(node.statement), check(node.expression));
    if (ts.isConditionalExpression(node)) {
      return f.updateConditionalExpression(
        node, check(node.condition, true), node.questionToken, visit(node.whenTrue), node.colonToken, visit(node.whenFalse),
      );
    }
    if (ts.isSwitchStatement(node)) {
      const value = probe('pick', frame.id, line(node), visit(node.expression), look());
      return inScope([], () =>
        f.updateSwitchStatement(
          node,
          value,
          f.updateCaseBlock(
            node.caseBlock,
            node.caseBlock.clauses.map((clause) =>
              ts.isCaseClause(clause)
                ? f.updateCaseClause(clause, visit(clause.expression), visitStatements(clause.statements))
                : f.updateDefaultClause(clause, visitStatements(clause.statements)),
            ),
          ),
        ),
      );
    }
    if (ts.isCatchClause(node)) {
      const names = node.variableDeclaration ? bindingNames(node.variableDeclaration.name) : [];
      return f.updateCatchClause(node, node.variableDeclaration, visitBody(node.block, names));
    }
    if (ts.isReturnStatement(node)) {
      const value = node.expression ? visit(node.expression) : f.createVoidZero();
      return f.updateReturnStatement(node, probe('ret', frame.id, line(node), value, look()));
    }
    if (ts.isThrowStatement(node)) {
      return f.updateThrowStatement(node, probe('raise', frame.id, line(node), visit(node.expression), look()));
    }
    if (ts.isAwaitExpression(node)) {
      const isPart = withStarts && frame.isSmall ? [f.createTrue()] : [];
      const wait = f.updateAwaitExpression(node, probe('wait', frame.id, line(node), visit(node.expression), ...isPart));
      return withStarts && !frame.isSmall ? probe('back', frame.id, wait) : wait;
    }
    return ts.visitEachChild(node, visitNode, context);
  }

  // Outside functions there's nothing to stop at, so only what's inside them gets probes
  return f.updateSourceFile(file, file.statements.map((statement) => visitNode(statement) as ts.Statement));
};

/* ── Reading names ─────────────────────────────────────────────────── */

function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : bindingNames(element.name)));
}

function declaredNames(node: ts.VariableStatement | ts.VariableDeclarationList): string[] {
  const { declarations } = ts.isVariableStatement(node) ? node.declarationList : node;
  return declarations.flatMap((d) => bindingNames(d.name));
}

function usedNames(root: ts.Node): Set<string> {
  const names = new Set<string>();
  const walk = (node: ts.Node) => {
    if (ts.isIdentifier(node)) names.add(node.text);
    ts.forEachChild(node, walk);
  };
  walk(root);
  return names;
}

function functionName(node: ts.FunctionLikeDeclaration): string {
  if (ts.isConstructorDeclaration(node)) return `new ${className(node)}`;
  if (node.name) {
    const name = ts.isPrivateIdentifier(node.name) || ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : 'method';
    return ts.isClassLike(node.parent) ? `${className(node)}.${name}` : name;
  }
  const { parent } = node;
  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  if (parent && ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  return 'the inner function';
}

function className(node: ts.Node): string {
  return ts.isClassLike(node.parent) ? (node.parent.name?.text ?? 'object') : 'object';
}

/** Whether a function is written right where it's handed to another one, as in `list.map((x) => x + 1)` */
function isCallback(node: ts.ArrowFunction): boolean {
  const { parent } = node;
  return !!parent && (ts.isCallExpression(parent) || ts.isNewExpression(parent)) && !!parent.arguments?.includes(node);
}

function shorten(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ');
  return oneLine.length > 60 ? `${oneLine.slice(0, 59)}…` : oneLine;
}

function withoutExport(modifiers: ts.NodeArray<ts.ModifierLike> | undefined): ts.ModifierLike[] | undefined {
  return modifiers?.filter((m) => m.kind !== ts.SyntaxKind.ExportKeyword && m.kind !== ts.SyntaxKind.DefaultKeyword);
}
