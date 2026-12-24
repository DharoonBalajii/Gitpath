/**
 * Boils a function down to plain facts that are the same for every language: its loops, checks,
 * calls and assignments, and where they are. Recognising an idea (detect.ts) only needs these.
 */

import type { CodeLanguage, Node } from './parser';

export interface Facts {
  name: string;
  /** Lines in the file, counted from 1 */
  start: number;
  end: number;
  /** A script is a whole file without functions in it */
  kind: 'function' | 'method' | 'class' | 'script';
  /** The class a method belongs to */
  owner: string | null;
  /** A React component or hook. It's mostly a container for the functions inside it. */
  isComponent: boolean;
  params: string[];
  text: string;
  /** The text without comments and docstrings, line for line, so that words in them don't count as code */
  code: string;
  loops: Loop[];
  checks: Check[];
  calls: Call[];
  /** The ones that call the function itself */
  selfCalls: Call[];
  sets: Assignment[];
  returns: Return[];
  /** Functions inside this one */
  inner: InnerFunction[];
  tries: number[];
  /** What happens after something in a `try` fails, and what happens either way */
  catches: Catch[];
  throws: number[];
  awaits: { line: number; inLoop: boolean }[];
}

export interface Loop {
  line: number;
  end: number;
  /** Counting up to something, going through items, or for as long as something is true */
  kind: 'count' | 'each' | 'while';
  /** The part that says how it goes round, without the body */
  head: string;
  /** How many loops it's inside of */
  depth: number;
}

export interface Check {
  line: number;
  /** Where the part that runs if it's true ends */
  end: number;
  kind: 'if' | 'choice' | 'switch';
  condition: string;
  /** What happens right away if it's true */
  then: 'return' | 'throw' | 'continue' | 'break' | null;
  inLoop: boolean;
  /** Whether it's one of the function's own lines and not inside another block */
  isTop: boolean;
}

export interface Call {
  /** Where its name is. In a chain, that's not where the statement starts. */
  line: number;
  end: number;
  /** The last part of what's called: `push` in `list.push(x)` */
  name: string;
  /** What it's called on: `list` in `list.push(x)` */
  on: string;
  args: string;
  inLoop: boolean;
  /** The call that this one is in a callback of, such as `map` for `find` in `a.map((x) => b.find(…))` */
  within: string[];
}

export interface Assignment {
  line: number;
  target: string;
  /** For `counts[word]`, `counts` and `word` */
  base: string;
  key: string | null;
  operator: string;
  value: string;
  inLoop: boolean;
  isNew: boolean;
}

export interface Catch {
  line: number;
  end: number;
  kind: 'catch' | 'finally';
  /** Which errors it's for, and what they're called: `error`, `KeyError as e` */
  what: string;
  /** The block without its comments. Empty if nothing happens in it. */
  body: string;
}

export interface Return {
  line: number;
  text: string;
  inLoop: boolean;
}

export interface InnerFunction {
  line: number;
  /** What the code around it can call it by */
  name: string | null;
  isReturned: boolean;
  text: string;
}

const FUNCTIONS = new Set([
  'function_declaration', 'function_expression', 'function', 'arrow_function', 'method_definition',
  'generator_function_declaration', 'generator_function', 'function_definition', 'lambda',
  'method_declaration', 'constructor_declaration', 'lambda_expression', 'func_literal',
]);
const CLASSES = new Set(['class_declaration', 'class', 'class_definition']);
const COMPREHENSIONS = new Set(['list_comprehension', 'dictionary_comprehension', 'set_comprehension', 'generator_expression']);
/** Calls that run what they're given once per item */
export const EACH_CALLS = /^(map|filter|forEach|reduce|some|every|find|findIndex|flatMap|sort|stream|anyMatch|allMatch)$/;

/** Every function and class in the file, or the file itself if it's a script without any. */
export function readFunctions(root: Node, language: CodeLanguage): Facts[] {
  const found: Facts[] = [];

  const walk = (node: Node, owner: string | null, insideFunction: boolean) => {
    let nextOwner = owner;
    let inside = insideFunction;
    if (CLASSES.has(node.type)) {
      nextOwner = node.childForFieldName('name')?.text ?? null;
      if (nextOwner && !insideFunction) found.push(readFacts(node, nextOwner, 'class', null, language));
    } else if (FUNCTIONS.has(node.type)) {
      const name = nameOf(node);
      const isContainer = !!name && isComponent(name, node, language);
      if (name && !insideFunction) {
        found.push({ ...readFacts(node, name, owner ? 'method' : 'function', owner, language), isComponent: isContainer });
      }
      // The logic of a component is in the functions inside it
      inside = !isContainer;
    }
    for (const child of node.namedChildren) walk(child, nextOwner, inside);
  };
  walk(root, null, false);
  if (!found.length) found.push(readFacts(root, '', 'script', null, language));
  return found;
}

function isComponent(name: string, node: Node, language: CodeLanguage): boolean {
  if (language === 'python' || language === 'java' || language === 'go') return false;
  if (/^use[A-Z]/.test(name)) return true;
  return /^[A-Z]/.test(name) && node.descendantsOfType(['jsx_element', 'jsx_self_closing_element', 'jsx_fragment']).length > 0;
}

/** What a function goes by, or null for one without a name, such as a callback */
function nameOf(node: Node): string | null {
  const own = node.childForFieldName('name')?.text;
  if (own) return own;
  let { parent } = node;
  // `const save = useCallback(async () => …)` is still called save
  if (parent?.type === 'arguments' && /^(React\.)?(useCallback|useMemo|memo|cache|async_handler|asyncHandler)$/.test(parent.parent?.childForFieldName('function')?.text ?? '')) {
    parent = parent.parent!.parent;
  }
  if (parent?.type === 'variable_declarator') return parent.childForFieldName('name')?.text ?? null;
  if (parent?.type === 'pair') return parent.childForFieldName('key')?.text.replace(/['"]/g, '') ?? null;
  if (parent?.type === 'public_field_definition') return parent.childForFieldName('name')?.text ?? null;
  if (parent?.type === 'short_var_declaration') return parent.childForFieldName('left')?.text ?? null;
  // `exports.getUser = …` and `Cart.prototype.add = …`. With `module.exports = …` it has no name.
  if (parent?.type === 'assignment_expression') {
    const left = parent.childForFieldName('left')?.text ?? '';
    return left === 'module.exports' ? null : (/[\w$]+$/.exec(left)?.[0] ?? null);
  }
  return null;
}

/**
 * Whether a function is a method, or was put on an object. Then its name alone means something else
 * inside of it: `res.vary = function (field) { vary(this, field); }` calls another `vary`.
 */
function isOnObject(node: Node, language: CodeLanguage): boolean {
  // Java looks in the class first
  if (language === 'java') return false;
  if (node.type === 'method_definition' || node.type === 'method_declaration') return true;
  if (node.type === 'function_definition') return CLASSES.has((node.parent?.type === 'decorated_definition' ? node.parent : node).parent?.parent?.type ?? '');
  if (node.childForFieldName('name')) return false;
  const { parent } = node;
  if (parent?.type === 'assignment_expression') return parent.childForFieldName('left')?.type !== 'identifier';
  return parent?.type === 'pair' || parent?.type === 'public_field_definition';
}

/** The ways to call a function from inside of it, such as `walk`, `this.walk` or `Tree.walk` */
function namesForItself(node: Node, name: string, owner: string | null, language: CodeLanguage): string[] {
  if (!name) return [];
  const receiver = node.childForFieldName('receiver')?.namedChildren[0]?.childForFieldName('name')?.text;
  const objects = ['this', 'self', 'cls', owner, receiver].filter(Boolean);
  const putOn = node.parent?.type === 'assignment_expression' ? [node.parent.childForFieldName('left')!.text] : [];
  return [...(isOnObject(node, language) ? [] : [name]), ...objects.map((object) => `${object}.${name}`), ...putOn];
}

/** Everything stays on its line, with spaces where the comments and docstrings were. */
function withoutComments(node: Node): string {
  const docstrings = node.descendantsOfType('expression_statement').filter((s) => s.namedChildCount === 1 && s.namedChildren[0]!.type === 'string');
  let { text } = node;
  for (const { startIndex, endIndex } of [...node.descendantsOfType(['comment', 'line_comment', 'block_comment']), ...docstrings]) {
    const from = startIndex - node.startIndex;
    const to = endIndex - node.startIndex;
    text = text.slice(0, from) + text.slice(from, to).replace(/[^\n]/g, ' ') + text.slice(to);
  }
  return text;
}

function readFacts(node: Node, name: string, kind: Facts['kind'], owner: string | null, language: CodeLanguage): Facts {
  const outer = statementOf(node);
  const itself = namesForItself(node, name, owner, language);
  const facts: Facts = {
    name, kind, owner,
    isComponent: false,
    start: outer.startPosition.row + 1,
    end: outer.endPosition.row + 1,
    params: paramsOf(node),
    text: outer.text,
    code: withoutComments(outer),
    loops: [], checks: [], calls: [], selfCalls: [], sets: [], returns: [], inner: [], tries: [], catches: [], throws: [], awaits: [],
  };
  const body = node.childForFieldName('body');

  interface Place {
    loops: number;
    within: string[];
    depth: number;
  }
  /** In Java, a method with the same name and other parameters is another method */
  const callsOverload = (call: Node) =>
    language === 'java' && call.childForFieldName('arguments')?.namedChildren.filter((arg) => !arg.type.endsWith('comment')).length !== facts.params.length;
  const visit = (current: Node, place: Place) => {
    const line = current.startPosition.row + 1;
    const inLoop = place.loops > 0 || place.within.some((call) => EACH_CALLS.test(call));
    let next = place;

    if (current !== node && FUNCTIONS.has(current.type)) {
      const { parent } = current;
      facts.inner.push({
        line,
        name: isOnObject(current, language) ? null : nameOf(current),
        isReturned: parent?.type === 'return_statement' || (parent?.type === 'arrow_function' && parent.childForFieldName('body')?.id === current.id),
        text: current.text,
      });
    }

    const loop = loopKind(current);
    if (loop) {
      const content = COMPREHENSIONS.has(current.type) ? null : current.childForFieldName('body');
      const head = content ? current.text.slice(0, Math.max(0, content.startIndex - current.startIndex)) : current.text;
      facts.loops.push({ line, end: current.endPosition.row + 1, kind: loop, head: oneLine(head), depth: place.loops });
      next = { ...place, loops: place.loops + 1 };
    }

    switch (current.type) {
      case 'if_statement':
      case 'elif_clause': {
        const isTop = place.depth === (body ? 1 : 0) && place.loops === 0 && !place.within.length;
        const consequence = current.childForFieldName('consequence');
        facts.checks.push({
          line, end: (consequence ?? current).endPosition.row + 1, kind: 'if', inLoop, isTop,
          condition: oneLine(unwrap(current.childForFieldName('condition')?.text ?? '')),
          then: firstStep(consequence),
        });
        break;
      }
      case 'ternary_expression':
      case 'conditional_expression':
        facts.checks.push({ line, end: current.endPosition.row + 1, kind: 'choice', condition: oneLine((current.childForFieldName('condition') ?? current).text), then: null, inLoop, isTop: false });
        break;
      case 'switch_statement':
      case 'switch_expression':
      case 'expression_switch_statement':
      case 'match_statement':
        facts.checks.push({
          line, end: current.endPosition.row + 1, kind: 'switch', then: null, inLoop, isTop: false,
          condition: oneLine(unwrap((current.childForFieldName('value') ?? current.childForFieldName('condition') ?? current.childForFieldName('subject'))?.text ?? '')),
        });
        break;
      case 'call_expression':
      case 'call':
      case 'new_expression':
      case 'method_invocation':
      case 'object_creation_expression': {
        const call: Call = { ...readCall(current), inLoop, within: place.within };
        facts.calls.push(call);
        if (itself.includes(call.on ? `${call.on}.${call.name}` : call.name) && !callsOverload(current)) facts.selfCalls.push(call);
        next = { ...next, within: [...place.within, call.name] };
        break;
      }
      case 'assignment_expression':
      case 'augmented_assignment_expression':
      case 'assignment':
      case 'augmented_assignment':
      case 'assignment_statement': {
        const left = current.childForFieldName('left');
        const right = current.childForFieldName('right');
        if (left) {
          const operator = current.childForFieldName('operator')?.text ?? '=';
          facts.sets.push({
            line, ...targetOf(left), operator, inLoop, value: oneLine(right?.text ?? ''),
            isNew: current.type === 'assignment' && !facts.sets.some((s) => s.target === left.text),
          });
        }
        break;
      }
      case 'update_expression':
      case 'inc_statement':
      case 'dec_statement': {
        const target = current.childForFieldName('argument') ?? current.namedChildren[0];
        if (target) facts.sets.push({ line, ...targetOf(target), operator: current.text.includes('--') ? '-=' : '+=', value: '1', inLoop, isNew: false });
        break;
      }
      case 'variable_declarator':
      case 'short_var_declaration':
      case 'var_spec': {
        const target = current.childForFieldName('name') ?? current.childForFieldName('left');
        const value = current.childForFieldName('value') ?? current.childForFieldName('right');
        if (target && value) facts.sets.push({ line, ...targetOf(target), operator: '=', value: oneLine(value.text), inLoop, isNew: true });
        break;
      }
      case 'public_field_definition':
      case 'field_definition': {
        const target = current.childForFieldName('name') ?? current.childForFieldName('property');
        if (target) facts.sets.push({ line, target: `this.${target.text}`, base: `this.${target.text}`, key: null, operator: '=', value: oneLine(current.childForFieldName('value')?.text ?? ''), inLoop: false, isNew: true });
        break;
      }
      case 'return_statement':
        facts.returns.push({ line, text: oneLine(current.text.replace(/^return\b\s*/, '').replace(/;$/, '')), inLoop: place.loops > 0 });
        break;
      case 'throw_statement':
      case 'raise_statement':
        facts.throws.push(line);
        break;
      case 'try_statement':
      case 'try_with_resources_statement':
        facts.tries.push(line);
        break;
      case 'catch_clause':
      case 'except_clause':
      case 'finally_clause': {
        const isBlock = (child: Node) => child.type === 'block' || child.type === 'statement_block';
        const block = current.namedChildren.find(isBlock);
        facts.catches.push({
          line, end: current.endPosition.row + 1,
          kind: current.type === 'finally_clause' ? 'finally' : 'catch',
          what: oneLine(current.namedChildren.find((child) => !isBlock(child) && child.type !== 'comment')?.text ?? ''),
          body: block ? oneLine(withoutComments(block).replace(/^\{|\}$/g, '')) : '',
        });
        break;
      }
      case 'await_expression':
      case 'await':
        facts.awaits.push({ line, inLoop: place.loops > 0 });
        break;
    }
    if (/block|body/.test(current.type)) next = { ...next, depth: next.depth + 1 };
    // In `a.filter(…).map(…)`, only what's between the brackets of `map` is inside of it
    const callee = next.within === place.within ? null : (current.childForFieldName('function') ?? current.childForFieldName('object'));
    for (const child of current.namedChildren) visit(child, child.id === callee?.id ? place : next);
  };
  visit(node, { loops: 0, within: [], depth: 0 });
  return facts;
}

/** The whole statement that a function is part of, so that `const f = () => …` includes the `const f` */
function statementOf(node: Node): Node {
  let current = node;
  while (current.parent && /^(variable_declarator|lexical_declaration|variable_declaration|export_statement|decorated_definition|pair|public_field_definition|assignment_expression|expression_statement)$/.test(current.parent.type)) {
    // Not the whole object, or a declaration of several things
    if (current.parent.type === 'pair' || (/_declaration$/.test(current.parent.type) && current.parent.namedChildCount > 1)) return current.parent.type === 'pair' ? current.parent : current;
    current = current.parent;
  }
  const { parent } = current;
  if (parent?.type === 'arguments' && parent.parent?.parent?.type === 'variable_declarator') return statementOf(parent.parent);
  return current;
}

function loopKind(node: Node): Loop['kind'] | null {
  switch (node.type) {
    case 'for_in_statement':
    case 'enhanced_for_statement':
      return 'each';
    case 'while_statement':
    case 'do_statement':
      return 'while';
    case 'for_statement': {
      // Python's `for` goes through items. Go uses `for` for everything.
      if (node.childForFieldName('right')) return /^range\(/.test(node.childForFieldName('right')!.text) ? 'count' : 'each';
      const clause = node.namedChildren[0]?.type;
      if (clause === 'range_clause') return 'each';
      if (clause === 'for_clause' || node.childForFieldName('initializer') || node.childForFieldName('init') || node.childForFieldName('increment') || node.childForFieldName('update')) return 'count';
      return 'while';
    }
    default:
      return COMPREHENSIONS.has(node.type) ? 'each' : null;
  }
}

function readCall(node: Node): Pick<Call, 'line' | 'end' | 'name' | 'on' | 'args'> {
  const args = oneLine(node.childForFieldName('arguments')?.text.slice(1, -1) ?? '');
  const line = node.startPosition.row + 1;
  const end = node.endPosition.row + 1;
  if (node.type === 'method_invocation') {
    const name = node.childForFieldName('name');
    return { line: name ? name.startPosition.row + 1 : line, end, name: name?.text ?? '', on: node.childForFieldName('object')?.text ?? '', args };
  }
  if (node.type === 'new_expression' || node.type === 'object_creation_expression') {
    const type = node.childForFieldName('constructor') ?? node.childForFieldName('type');
    return { line, end, name: `new ${type?.text.replace(/<[\s\S]*$/, '') ?? ''}`, on: '', args };
  }
  const callee = node.childForFieldName('function');
  const property = callee?.childForFieldName('property') ?? callee?.childForFieldName('attribute') ?? callee?.childForFieldName('field');
  if (!callee || !property) return { line, end, name: callee?.text ?? '', on: '', args };
  const on = callee.childForFieldName('object') ?? callee.childForFieldName('operand');
  return { line: property.startPosition.row + 1, end, name: property.text, on: oneLine(on?.text ?? ''), args };
}

function targetOf(node: Node): Pick<Assignment, 'target' | 'base' | 'key'> {
  // Go wraps even a single target in a list
  const inner = node.type === 'expression_list' && node.namedChildCount === 1 ? node.namedChildren[0]! : node;
  const target = oneLine(inner.text);
  const base = inner.childForFieldName('object') ?? inner.childForFieldName('value') ?? inner.childForFieldName('array') ?? inner.childForFieldName('operand');
  const key = inner.childForFieldName('index') ?? inner.childForFieldName('subscript');
  return key && base ? { target, base: oneLine(base.text), key: oneLine(key.text) } : { target, base: target, key: null };
}

/** The first thing a block does, if that's leaving */
function firstStep(node: Node | null): Check['then'] {
  let current = node;
  while (current && /^(statement_block|block|else_clause)$/.test(current.type)) {
    // One line of clean-up or logging before leaving still counts
    const statements = current.namedChildren.filter((child) => child.type !== 'comment');
    current = statements.length <= 2 ? (statements.at(-1) ?? null) : null;
  }
  const match = /^(return|throw|raise|continue|break)_/.exec(current?.type ?? '');
  return match ? (match[1] === 'raise' ? 'throw' : (match[1] as Check['then'])) : null;
}

function paramsOf(node: Node): string[] {
  const list = node.childForFieldName('parameters');
  if (!list) return node.childForFieldName('parameter') ? [node.childForFieldName('parameter')!.text] : [];
  return list.namedChildren
    .map((p) => (p.childForFieldName('pattern') ?? p.childForFieldName('name') ?? p).text.replace(/^\.\.\./, ''))
    .map((name) => /^[A-Za-z_$][\w$]*/.exec(name)?.[0] ?? '')
    .filter(Boolean);
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function unwrap(text: string): string {
  return /^\([\s\S]*\)$/.test(text) ? text.slice(1, -1).trim() : text;
}
