/**
 * Recognises the ideas in the catalogue in real code. No AI is involved: each rule looks at the
 * facts about a function (facts.ts) and gives the lines that made it say yes.
 *
 * The rules would rather miss something than call it what it isn't, so most of them need two signs.
 */

import type { PatternId } from '../patterns/catalogue';
import { EACH_CALLS, type Assignment, type Call, type Check, type Facts, type Loop } from './facts';

export interface Match {
  pattern: PatternId;
  /** How sure the rule is, from 0 to 1 */
  confidence: number;
  /** The lines of the file that show it */
  lines: number[];
}

type Rule = (f: Facts) => { confidence: number; lines: (number | undefined)[] } | null;

/** Everything recognised in a function, surest first. */
export function detectPatterns(facts: Facts): Match[] {
  const matches: Match[] = [];
  for (const [pattern, rule] of Object.entries(RULES) as [PatternId, Rule][]) {
    if (facts.kind === 'class' && pattern !== 'object-with-state') continue;
    const found = rule(facts);
    if (!found) continue;
    const lines = [...new Set(found.lines.filter((line) => line !== undefined))].sort((a, b) => a - b);
    matches.push({ pattern, confidence: Math.min(1, found.confidence), lines });
  }
  const names = new Set(matches.map((m) => m.pattern));
  return matches
    .filter(({ pattern }) => !(MORE_EXACT[pattern] ?? []).some((better) => names.has(better)))
    .sort((a, b) => b.confidence - a.confidence);
}

/** If one of the ideas on the right is there too, the one on the left is only part of it */
const MORE_EXACT: Partial<Record<PatternId, PatternId[]>> = {
  recursion: ['tree-walk', 'graph-search', 'backtracking', 'what-comes-first', 'retry'],
  'tree-walk': ['graph-search', 'what-comes-first'],
  queue: ['graph-search', 'sliding-window', 'what-comes-first'],
  stack: ['backtracking', 'graph-search', 'top-few'],
  'seen-set': ['graph-search', 'what-comes-first', 'idempotency'],
  'nested-loops': ['grid-walk', 'sliding-window', 'building-up', 'graph-search', 'two-pointers'],
  'running-total': ['sliding-window', 'counting', 'building-up'],
  'best-so-far': ['sliding-window', 'building-up'],
  'two-pointers': ['binary-search', 'sliding-window'],
  'early-exit': ['binary-search', 'two-pointers', 'retry', 'memoization', 'graph-search'],
  'async-steps': ['retry', 'debounce', 'race-condition', 'transaction'],
  'custom-sort': ['top-few', 'ranges'],
  'lookup-table': ['counting', 'grouping', 'memoization', 'merging-records', 'state-machine', 'graph-search', 'building-up'],
  closures: ['debounce', 'memoization', 'events'],
  'filter-and-map': ['merging-records'],
  'error-handling': ['retry', 'transaction'],
};

const RULES: Partial<Record<PatternId, Rule>> = {
  counting(f) {
    const tallies = f.sets.filter(
      (s) =>
        s.key !== null && s.inLoop &&
        ((s.operator === '+=' && s.value === '1') || (s.operator === '=' && /\+ ?1\)?$/.test(s.value) && s.value.replace(/^\(+/, '').startsWith(s.base))),
    );
    const byCall = f.calls.filter(
      (c) =>
        (c.name === 'set' && /\.get\(.*\+ ?1\)?$/.test(c.args)) ||
        (c.name === 'put' && /getOrDefault\(.*\+ ?1$/.test(c.args)) ||
        (c.name === 'merge' && /, ?1,/.test(c.args)) ||
        /^(collections\.)?Counter$/.test(c.name) || c.name === 'Counter' || c.name === 'countBy',
    );
    return found(0.85, [...tallies, ...byCall]);
  },

  grouping(f) {
    const ready = f.calls.filter((c) => c.name === 'groupBy' || (c.name === 'groupingBy'));
    const pushes = f.calls.filter(
      (c) =>
        /^(push|append|add)$/.test(c.name) && c.inLoop &&
        (/\]!?$/.test(c.on) || /\.get\([^)]*\)!?$/.test(c.on) || /(\?\?=|\|\|=)/.test(c.on) || /(setdefault|computeIfAbsent)\(/.test(c.on)) &&
        !/^\w+\[\w+\.length/.test(c.on) &&
        !/\[(-1|0|i|j)\]$/.test(c.on),
    );
    // Go has no push: `groups[key] = append(groups[key], item)`
    const appends = f.sets.filter((s) => s.key !== null && s.inLoop && s.value.startsWith(`append(${s.target}`));
    const copies = f.sets.filter((s) => s.key !== null && s.inLoop && s.value.startsWith(`[...${s.base}[`));
    return found(0.85, [...ready, ...pushes, ...appends, ...copies]);
  },

  'seen-set'(f) {
    const sets = f.sets.filter((s) => /^(new (Hash)?Set\b|set\(|map\[\w+\](bool|struct)|make\(map\[\w+\](bool|struct))/.test(s.value));
    const names = sets.map((s) => s.base);
    const asks = f.calls.filter((c) => /^(has|contains)$/.test(c.name) && names.includes(c.on));
    const adds = f.calls.filter((c) => c.name === 'add' && names.includes(c.on));
    const inPython = f.checks.filter((c) => names.some((name) => new RegExp(`\\bin ${escape(name)}\\b`).test(c.condition)));
    const inGo = f.sets.filter((s) => s.key !== null && names.includes(s.base) && /^(true|struct\{\}\{\})$/.test(s.value));
    if ((asks.length || inPython.length || inGo.length) && (adds.length || inGo.length)) return found(0.8, [...asks, ...inPython, ...adds, ...inGo]);

    // A list can do the same job, only slower
    const inList = f.calls.filter((c) => /^(push|append)$/.test(c.name) && c.inLoop && f.sets.some((s) => s.base === c.on && s.isNew && !s.inLoop && /^(\[\]|list\(\))$/.test(s.value))).flatMap((put) => {
      const asked = [
        ...f.calls.filter((c) => c.name === 'includes' && c.on === put.on && c.args === put.args),
        ...f.checks.filter((c) => new RegExp(`${escape(put.args)} (not )?in ${escape(put.on)}\\b`).test(c.condition)),
      ];
      return asked.length ? [...asked, put] : [];
    });
    if (inList.length) return found(0.7, inList);

    // Making a list unique in one go
    const unique = lines(f, /\[\.\.\.new Set\(|Array\.from\(new Set\(|list\(set\(|\.indexOf\(\w+\) ===? \w+/);
    return found(0.6, unique);
  },

  'lookup-table'(f) {
    const built = f.sets.filter((s) => s.key !== null && s.operator === '=' && s.inLoop && !isNumber(s.key) && !/^\w+ ?[-+] ?\d$/.test(s.key));
    const builtByCall = f.calls.filter((c) => /^(set|put)$/.test(c.name) && c.inLoop && c.args.includes(','));
    const builtAtOnce = f.sets.filter((s) => /^(new Map\(.+\.map\(|Object\.fromEntries\(|\{.+ for .+ in .+\})/.test(s.value));
    const tables = [...built.map((s) => s.base), ...builtByCall.map((c) => c.on), ...builtAtOnce.map((s) => s.base)];
    const reads = f.calls.filter((c) => /^(get|has|containsKey|getOrDefault)$/.test(c.name) && tables.includes(c.on));
    const readLines = tables.flatMap((name) => lines(f, new RegExp(`[^\\w.]${escape(name)}\\[[^\\]]+\\](?! ?=[^=])`)));
    const start = Math.min(...[...built, ...builtByCall, ...builtAtOnce].map((x) => x.line));
    const later = [...reads.map((r) => r.line), ...readLines].filter((line) => line > start);
    if (later.length) return found(0.75, [...built, ...builtByCall, ...builtAtOnce, ...later]);

    // A table written out by hand, read with something that isn't known in advance
    const written = f.sets.filter((s) => s.isNew && !s.inLoop && isWrittenTable(s.value));
    const choices = written.flatMap(({ base, line }) =>
      lines(f, new RegExp(`[^\\w.]${escape(base)}\\[(?!['"\`\\d])[^\\]]+\\]`)).filter((l) => l > line).flatMap((l) => [line, l]),
    );
    return found(0.55, choices);
  },

  'filter-and-map'(f) {
    const keeps = f.calls.filter((c) => c.name === 'filter' && /=>|function|lambda|->|\w/.test(c.args));
    const makes = f.calls.filter((c) => /^(map|flatMap|join)$/.test(c.name) && c.args);
    if (keeps.length && makes.length) return found(0.6, [...keeps, ...makes]);
    const comprehension = f.loops.filter((l) => /^[[{(].* for .* in .* if /.test(l.head));
    return found(0.6, comprehension);
  },

  'custom-sort'(f) {
    const sorts = f.calls.filter(
      (c) =>
        // `Arrays.sort(list)` and `list.sort(reverse=True)` have no rule of their own
        (/^(sort|toSorted)$/.test(c.name) && /\w/.test(c.args) && !/^reverse ?= ?\w+$/.test(c.args) && (!/^(Arrays|Collections)$/.test(c.on) || c.args.includes(','))) ||
        (c.name === 'sorted' && /key ?=/.test(c.args)) ||
        (/^(Slice|SliceStable|SortFunc|SortStableFunc)$/.test(c.name) && /^(sort|slices)$/.test(c.on)) ||
        // Lodash and the like. `db.select().orderBy(…)` leaves the sorting to the database.
        (/^(sortBy|orderBy)$/.test(c.name) && /^(_|R|lodash)?$|^_(\.chain)?\(/.test(c.on)) ||
        (c.name === 'comparing' && c.on === 'Comparator'),
    );
    return found(0.6, sorts);
  },

  'merging-records'(f) {
    // `{ ...old, ...changes }`, in a list or a table that is looked up by id
    const byId = lines(f, /(\w+\.)?\b(id|key|slug|_id)\b ?===? ?.+\? ?\{ ?\.\.\./);
    const spreads = lines(f, /\{ ?(\.\.\.[^,}]+, ?)+\.\.\.|\{\*\*\w+, ?\*\*/);
    const looksUp = f.calls.some((c) => /^(get|find|findIndex|has)$/.test(c.name));
    // With nothing to update it only makes sure that a record is there
    const upserts = f.calls.filter((c) => /^(upsert|insert_or_update)$/.test(c.name) && !/\bupdate: ?\{ ?\}/.test(c.args));
    if (byId.length) return found(0.7, byId);
    return spreads.length && looksUp ? found(0.7, spreads) : found(0.45, upserts);
  },

  chunking(f) {
    const jumps = f.loops.filter((l) => l.kind === 'count' && /(\+= ?(?!1\b)\w+|, ?\w+\)$|, ?\w+\) ?:$)/.test(l.head) && !/\+\+/.test(l.head));
    const CUT = /(?:slice|subList|substring)\((\w+), ?\1 ?\+|\[(\w+) ?: ?\2 ?\+/;
    const cuts = lines(f, CUT);
    const places = cuts.map((line) => CUT.exec(lineAt(f, line))).map((m) => m?.[1] ?? m?.[2]);
    // `while (start < end)` with `start += size` in it
    const steps = f.sets.filter((s) => s.inLoop && s.operator === '+=' && s.value !== '1' && places.includes(s.base));
    return (jumps.length || steps.length) && cuts.length ? found(0.85, [...jumps, ...cuts, ...steps]) : null;
  },

  'top-few'(f) {
    const heaps = f.calls.filter((c) => /^(heappush|heappop|nlargest|nsmallest|heappushpop|heapreplace)$/.test(c.name) || c.name === 'new PriorityQueue');
    // Making one isn't the idea yet. Things have to go in and come out.
    if (heaps.some((c) => /pop|replace|largest|smallest/.test(c.name)) || (heaps.length && f.calls.some((c) => c.name === 'poll'))) return found(0.8, heaps);
    const cuts = lines(f, /\.sort\(.*\)\s*\.slice\(0, ?\w+\)|\)\.slice\(0, ?\w+\)|sorted\(.+\)\[: ?\w+\]/);
    const sorts = f.calls.filter((c) => /^(sort|toSorted|sorted)$/.test(c.name));
    const slices = f.calls.filter((c) => c.name === 'slice' && /^0, ?\w+$/.test(c.args));
    if (sorts.length && (slices.length || cuts.length)) return found(0.65, [...sorts, ...slices, ...cuts]);
    const drops = f.checks.filter((c) => c.inLoop && /(length|len\(|size\(\)).*>/.test(c.condition));
    const popped = f.calls.filter((c) => /^(pop|shift)$/.test(c.name) && c.inLoop && sorts.some((s) => s.on === c.on && s.inLoop));
    return drops.length && popped.length ? found(0.7, [...sorts, ...drops, ...popped]) : null;
  },

  'running-total'(f) {
    const totals = f.sets.filter((s) => s.operator === '+=' && s.key === null && s.inLoop && s.value !== '1' && startsAtNumber(f, s));
    // One that starts at '' puts a text together
    const reduces = f.calls.filter((c) => c.name === 'reduce' && /=> ?\(?\w+ ?\+ |\+ ?\w+[.\w]*\)?, ?0$/.test(c.args) && !/, ?(''|""|``)$/.test(c.args));
    const sums = f.calls.filter((c) => c.name === 'sum' && f.loops.length > 0);
    return found(totals.length || reduces.length ? 0.6 : 0.4, [...totals, ...reduces, ...sums]);
  },

  'best-so-far'(f) {
    const byMax = f.sets.filter((s) => s.inLoop && s.key === null && new RegExp(`(max|min|Max|Min)\\w*\\(.*\\b${escape(s.base)}\\b`).test(s.value));
    const byCheck = f.checks.filter((c) => {
      if (!c.inLoop || !/[<>]/.test(c.condition)) return false;
      // `if (i < path.length) path = path.slice(i)` only makes something shorter
      const isBetter = (s: Assignment) => mentions(c.condition, s.base) && compared(c.condition, s) && !mentions(s.value, s.base);
      return f.sets.some((s) => s.inLoop && s.operator === '=' && !s.isNew && s.line >= c.line && s.line <= c.line + 2 && isBetter(s));
    });
    return found(0.75, [...byMax, ...byCheck]);
  },

  'early-exit'(f) {
    const leaves = f.checks.filter((c) => c.inLoop && (c.then === 'return' || c.then === 'break') && f.loops.some((l) => l.line < c.line && l.end >= c.line));
    if (leaves.length) return found(0.6, [...f.loops.filter((l) => leaves.some((c) => l.line < c.line && l.end >= c.line)), ...leaves]);
    const finds = f.calls.filter((c) => /^(find|findIndex|some|every|anyMatch|allMatch)$/.test(c.name) && /=>|function|->/.test(c.args));
    const inPython = f.calls.filter((c) => /^(any|all|next)$/.test(c.name) && / for /.test(c.args));
    return found(0.35, [...finds, ...inPython]);
  },

  'nested-loops'(f) {
    const inner = f.loops.filter((l) => l.depth > 0 && l.kind !== 'while');
    if (inner.length) return found(0.6, [...f.loops.filter((l) => l.depth === 0 && inner.some((i) => i.line >= l.line && i.end <= l.end)), ...inner]);
    // A search through one list for every item of another is a loop in a loop too
    const hidden = f.calls.filter((c) => /^(find|findIndex|filter|includes|some)$/.test(c.name) && c.args && c.inLoop && goesThrough(f, c));
    return found(0.5, hidden);
  },

  'two-pointers'(f) {
    for (const loop of f.loops) {
      if (loop.kind !== 'while') continue;
      const [, a, b] = /\b([A-Za-z_]\w*) ?<=? ?([A-Za-z_]\w*)\b/.exec(loop.head) ?? [];
      if (!a || !b) continue;
      const inside = f.sets.filter((s) => s.line > loop.line && s.line <= loop.end);
      const moves = (name: string, sign: string) => inside.filter((s) => s.base === name && s.operator === sign && s.key === null);
      const both = [...moves(a, '+='), ...moves(b, '-=')];
      if (moves(a, '+=').length && moves(b, '-=').length) return found(0.9, [loop, ...both]);
    }
    return null;
  },

  'sliding-window'(f) {
    const leaves = f.sets.filter((s) => s.inLoop && s.operator === '-=' && /\[.+-.+\]|\[\w*(left|start|begin)\w*\]/i.test(s.value));
    if (leaves.length) return found(0.85, leaves);
    // One end moves with the loop, the other catches up
    const outer = f.loops.find((l) => l.depth === 0 && l.kind !== 'while');
    const catching = f.loops.filter((l) => l.depth === 1 && l.kind === 'while');
    const isOuterEnd = (name: string) => new RegExp(`\\b${escape(name)} ?(\\+\\+|\\+=)|\\+\\+${escape(name)}\\b`).test(outer?.head ?? '');
    const moves = f.sets.filter(
      (s) =>
        s.operator === '+=' && s.value === '1' && /left|start|begin|low|^l$|^i$/i.test(s.base) && !isOuterEnd(s.base) &&
        catching.some((l) => s.line > l.line && s.line <= l.end),
    );
    return outer && moves.length ? found(0.85, [outer, ...catching, ...moves]) : null;
  },

  'binary-search'(f) {
    const halves = f.sets.filter((s) => /\(\s*\w+ ?\+ ?\w+\s*\) ?(\/|>>|\/\/|>>>) ?[12]|\w+ ?\+ ?\(\s*\w+ ?- ?\w+\s*\) ?\/ ?2/.test(s.value));
    const loop = f.loops.find((l) => l.kind === 'while');
    if (halves.length && (loop || f.selfCalls.length)) return found(0.95, [loop, ...halves]);
    return found(0.6, f.calls.filter((c) => /^bisect/.test(c.name) || /^binarySearch$/.test(c.name)));
  },

  ranges(f) {
    const START = String.raw`\b[\w.[\]]*([sS]tart|[bB]egin|[fF]rom|[cC]heckIn)\w*`;
    const END = String.raw`\b[\w.[\]]*([eE]nd|[uU]ntil|[cC]heckOut)\w*`;
    const compares = new RegExp(`${START} ?[<>]=? ?${END}|${END} ?[<>]=? ?${START}`);
    const tests = f.checks.filter((c) => compares.test(c.condition));
    const sorted = f.calls.filter((c) => c.name === 'sort' && (/\w\[0\] ?- ?\w\[0\]/.test(c.args) || new RegExp(START).test(c.args)));
    const joined = lines(f, /\w+\[1\] ?= ?Math\.max\(|\.end\w* ?= ?(Math\.)?max\(/);
    if (sorted.length && (tests.length || joined.length)) return found(0.9, [...sorted, ...tests, ...joined]);
    // Numbers that follow each other become one range: `if (n === last.to + 1) last.to = n`
    const grows = f.sets.filter(({ target, value, inLoop }) => {
      const comesNext = new RegExp(`(^|[^\\w.])${escape(value)} ?={2,3} ?${escape(target)} ?\\+ ?1\\b`);
      return inLoop && /[.\]]/.test(target) && f.checks.some((c) => comesNext.test(c.condition));
    });
    if (grows.length) return found(0.8, [...f.calls.filter((c) => c.name === 'sort' || c.name === 'sorted'), ...grows]);
    // Two ranges overlap when each one starts before the other ends
    const both = lines(f, new RegExp(`(${compares.source}).*(&&|and).*(${compares.source})`));
    return found(0.7, both);
  },

  'grid-walk'(f) {
    const squares = lines(f, /\b\w+(\[\w+( ?[-+] ?\w+)?\]|\?\.\[\w+( ?[-+] ?\w+)?\]){2}/);
    const isNested = f.loops.some((l) => l.depth > 0);
    // Rows and columns have numbers. `handlers[name][code]` is a table inside a table.
    const areCounted =
      f.loops.some((l) => l.kind === 'count' || (l.kind === 'while' && /<|>/.test(l.head)) || /enumerate|entries\(\)|range|\b(rows?|cols?|columns?)\b/.test(l.head)) ||
      squares.some((line) => /\[\w+ ?[-+] ?\w+\]/.test(lineAt(f, line)));
    return isNested && areCounted && squares.length ? found(0.75, [...f.loops.filter((l) => l.depth < 2), ...squares]) : null;
  },

  remainders(f) {
    const REST = /[\w)\]] ?%=? ?\(?([\w.]+)/;
    const rests = lines(f, REST).filter((n) => {
      const isText = /['"`][^'"`]*%[^'"`]*['"`]/.test(lineAt(f, n));
      // `n % 2 === 0` only asks whether it's even, and doesn't do anything with what is left
      const isQuestion = /% ?[\w.]+\)? ?([!=<>]=?|\?|and\b|or\b|&&|\|\|)/.test(lineAt(f, n)) || f.checks.some((c) => c.line === n && c.condition.includes('%'));
      return !isText && !isQuestion;
    });
    const sizes = rests.map((n) => REST.exec(lineAt(f, n))![1]!);
    const byTheSame = sizes.map((size) => `[\\w)\\]] ?//?=? ?\\(?${escape(size)}\\b${size === '2' ? '|>>=? ?1\\b' : ''}`);
    const divisions = sizes.length ? lines(f, new RegExp(byTheSame.join('|'))) : [];
    return found(0.7, divisions.length ? [...rests, ...divisions] : lines(f, /\bdivmod\(/));
  },

  'guard-clauses'(f) {
    const guards = f.checks.filter((c) => c.kind === 'if' && c.isTop && (c.then === 'return' || c.then === 'throw'));
    return guards.length < 2 ? null : found(Math.min(0.75, 0.45 + guards.length * 0.07), guards);
  },

  'state-machine'(f) {
    const isReducer = /reducer/i.test(f.name) || (f.params[0] === 'state' && f.params[1] === 'action');
    // `switch (type)` that picks a colour for each type doesn't keep track of anything
    const isChanged = (name: string) =>
      f.sets.some((s) => s.base === name && !s.isNew) || f.calls.some((c) => c.name.toLowerCase() === `set${name.replace(/^.*\./, '').toLowerCase()}`);
    const switches = f.checks.filter((c) => c.kind === 'switch');
    const byState = switches.filter((c) => /(state|status|step|phase|stage|mode)$/i.test(c.condition) && isChanged(c.condition));
    const byEvent = switches.filter((c) => /^(\w*\.)*(action|event|evt|e|msg|message)\.(type|kind)$/i.test(c.condition));
    if (isReducer && switches.length) return found(0.85, switches);
    if (byState.length) return found(0.7, byState);
    if (byEvent.length) return found(0.5, byEvent);
    const moves = f.sets.filter((s) => /^\w*(state|status|phase|stage)$/i.test(s.base) && /\[[^\]]+\](\?\.)?\[|^['"`]\w+['"`]$/.test(s.value) && !s.isNew);
    const tables = lines(f, /\w+\[\w*([sS]tate|[sS]tatus)\w*\](\?\.)?\[/);
    if (tables.length) return found(0.75, [...tables, ...moves]);
    return new Set(moves.map((m) => m.value)).size > 1 ? found(0.6, moves) : null;
  },

  'text-parsing'(f) {
    const calls = f.calls.filter(isAboutText);
    const cuts = calls.filter((c) => /^(split|indexOf|lastIndexOf|substring|charAt|charCodeAt|startsWith|endsWith|partition|strip|trim|match|matchAll|exec|Split|Index|TrimSpace|Fields)$/.test(c.name));
    const tidies = calls.filter((c) => /^(replace|replaceAll|toLowerCase|toUpperCase|lower|upper|join)$/.test(c.name));
    const kinds = new Set([...cuts, ...tidies].map((c) => c.name));
    if (!cuts.length && tidies.filter((c) => c.name.startsWith('replace')).length < 2) return null;
    return kinds.size < 2 && cuts.length + tidies.length < 3 ? null : found(Math.min(0.7, 0.4 + kinds.size * 0.08), [...cuts, ...tidies]);
  },

  stack(f) {
    const pushes = f.calls.filter((c) => /^(push|append)$/.test(c.name));
    const pops = f.calls.filter((c) => c.name === 'pop' && !c.args && pushes.some((p) => p.on === c.on));
    return pops.length ? found(0.7, [...pushes.filter((p) => pops.some((c) => c.on === p.on)), ...pops]) : null;
  },

  queue(f) {
    const joins = f.calls.filter((c) => /^(push|append|add|offer|enqueue)$/.test(c.name));
    const leaves = f.calls.filter((c) => (/^(shift|popleft|poll|dequeue)$/.test(c.name) || (c.name === 'pop' && c.args === '0')) && (joins.some((j) => j.on === c.on) || c.inLoop));
    // Go does it by hand: `next := queue[0]`, then `queue = queue[1:]`. Once by itself, that only cuts off a first letter.
    const inGo = f.sets.filter((s) => s.value === `${s.base}[1:]` && (s.inLoop || /queue|poll/i.test(f.name)) && lines(f, new RegExp(`(=|return) *${escape(s.base)}\\[0\\]`)).length);
    return found(0.7, leaves.length ? [...joins.filter((j) => leaves.some((l) => l.on === j.on)), ...leaves] : inGo);
  },

  recursion(f) {
    return found(0.75, f.selfCalls);
  },

  'tree-walk'(f) {
    const calls = f.selfCalls;
    const BRANCHES = /\b(children|childNodes|replies|left|right|subtasks|subfolders|nodes|branches|entries|nested|descendants)\b/;
    const branches = lines(f, BRANCHES);
    return calls.length && branches.length ? found(0.85, [...branches, ...calls]) : null;
  },

  'graph-search'(f) {
    const NEXT = /\b(neighbou?rs?|adjacent|adj|edges|links|graph|connections|friends|directions|dirs)\b/i;
    const seen = f.sets.filter((s) => /^(seen|visited|explored|reached)/i.test(s.base) || /^new (Hash)?Set\(\[/.test(s.value) || /^\{\w+\}$/.test(s.value));
    const asks = f.calls.filter((c) => /^(has|contains|includes)$/.test(c.name) && /seen|visited|explored/i.test(c.on));
    const inPython = f.checks.filter((c) => /\bin (seen|visited|explored)/.test(c.condition));
    const waits = f.calls.filter((c) => /^(shift|popleft|poll|pop)$/.test(c.name) && c.inLoop);
    const nexts = lines(f, NEXT);
    const spreads = waits.length > 0 || f.selfCalls.length > 0;
    const remembers = seen.length + asks.length + inPython.length > 0;
    return remembers && spreads && nexts.length ? found(0.9, [...seen, ...waits, ...asks, ...inPython, ...nexts]) : null;
  },

  backtracking(f) {
    const calls = [...f.selfCalls, ...innerCallsItself(f)];
    for (const call of calls) {
      const before = f.calls.filter((c) => /^(push|append|add)$/.test(c.name) && c.line <= call.line && c.line >= call.line - 3);
      const after = f.calls.filter((c) => /^(pop|remove|removeLast|delete)$/.test(c.name) && c.line >= call.line && c.line <= call.line + 3);
      const undone = after.find((a) => before.some((b) => b.on === a.on));
      if (undone) return found(0.9, [...before.filter((b) => b.on === undone.on), call, undone]);
    }
    return null;
  },

  'building-up'(f) {
    const steps = f.sets.filter((s) => {
      if (s.key === null || !s.inLoop) return false;
      const reads = [...s.value.matchAll(new RegExp(`\\b${escape(s.base)}\\[([^\\]]+)\\]`, 'g'))].map((m) => m[1]!);
      return reads.some((key) => key !== s.key && /[-+]/.test(key));
    });
    return found(0.85, steps);
  },

  'what-comes-first'(f) {
    const NEEDS = /\b(depends?On|dependenc(y|ies)|deps|needs|prerequisites?|requires|in_?degree|topological|topo)/i;
    const needs = lines(f, NEEDS);
    const orders = f.calls.filter((c) => /^(push|append|add)$/.test(c.name) && /order|result|sorted/i.test(c.on));
    const spreads = f.selfCalls.length + innerCallsItself(f).length > 0 || f.calls.some((c) => /^(shift|popleft|poll|pop)$/.test(c.name));
    return needs.length && orders.length && spreads ? found(0.9, [...needs, ...orders]) : null;
  },

  'async-steps'(f) {
    const together = f.calls.filter((c) => c.on === 'Promise' && /^(all|allSettled|race|any)$/.test(c.name));
    const inPython = f.calls.filter((c) => c.name === 'gather' && c.on === 'asyncio');
    if (together.length || inPython.length) return found(0.7, [...together, ...inPython, ...f.awaits]);
    const inLoop = f.awaits.filter((a) => a.inLoop);
    if (inLoop.length) return found(0.55, inLoop);
    return new Set(f.awaits.map((a) => a.line)).size > 1 ? found(f.tries.length ? 0.45 : 0.4, f.awaits) : null;
  },

  retry(f) {
    const NAMES = /\b(retry|retries|attempts?|backoff|max_?retries|tries)\b/i;
    const named = lines(f, NAMES);
    const again = f.loops.length > 0 || f.selfCalls.length > 0;
    return f.tries.length && again && (named.length || NAMES.test(f.name)) ? found(0.85, [...named.slice(0, 3), ...f.tries]) : null;
  },

  debounce(f) {
    // Called again too soon, it stops the old timer and starts a new one. Tidying up at the end isn't that.
    const starts = f.calls.filter((c) => c.name === 'setTimeout');
    const clears = f.calls.filter(
      (c) => c.name === 'clearTimeout' && starts.some((s) => s.line > c.line) && !/return (\(\)|function)/.test(lineAt(f, c.line)),
    );
    if (clears.length) return found(0.85, [...clears, ...starts]);
    const throttles = f.checks.filter((c) => /(now|Date\.now\(\)) ?- ?\w*last\w*/i.test(c.condition));
    return found(0.6, throttles);
  },

  memoization(f) {
    const CACHE = /cache|memo|^saved$/i;
    const asks = f.calls.filter((c) => /^(has|get|containsKey|getItem)$/.test(c.name) && CACHE.test(c.on));
    const saves = f.calls.filter((c) => /^(set|put|setex|setItem)$/.test(c.name) && CACHE.test(c.on));
    if (asks.length && saves.length) return found(0.85, [...asks, ...saves]);
    const writes = f.sets.filter((s) => s.key !== null && CACHE.test(s.base));
    const reads = f.checks.filter((c) => writes.some((w) => c.condition.includes(w.base)));
    if (writes.length && reads.length) return found(0.85, [...reads, ...writes]);
    return found(0.6, lines(f, /@(functools\.)?(lru_)?cache\b/));
  },

  events(f) {
    const LISTENERS = /listeners|subscribers|handlers|observers|callbacks/i;
    // Counting or listing the listeners isn't telling them anything
    const isTold = (names: string[], from: number, to: number) =>
      f.calls.some((c) => c.line >= from && c.line <= to && (c.on ? names.includes(c.on) && TELLS.test(c.name) : names.includes(c.name)));
    const calls = f.loops.filter((l) => LISTENERS.test(l.head) && isTold(itemNames(l), l.line, l.end));
    const each = f.calls.filter((c) => c.name === 'forEach' && LISTENERS.test(c.on) && isTold([firstParam(c.args)], c.line, c.line + 5));
    if (calls.length || each.length) return found(0.75, [...calls, ...each]);
    const signsUp = f.calls.filter((c) => /^(on|addEventListener|subscribe|addListener|once)$/.test(c.name) && c.args);
    const signsOff = f.calls.filter((c) => /^(off|removeEventListener|unsubscribe|removeListener)$/.test(c.name));
    return signsUp.length ? found(signsOff.length ? 0.65 : 0.45, [...signsUp, ...signsOff]) : null;
  },

  closures(f) {
    const own = f.sets.filter((s) => s.isNew && !s.inLoop).map((s) => s.base);
    const returned = f.inner.filter((inner) => inner.isReturned && [...own, ...f.params].some((name) => mentions(inner.text, name)));
    // In a component, cleaning up after an effect returns a function too
    if (f.calls.some((c) => /^use(Effect|LayoutEffect)$/.test(c.name))) return null;
    const changes = own.some((name) => returned.some((r) => new RegExp(`\\b${escape(name)}\\b ?(=[^=]|\\+=|-=|\\+\\+|--)`).test(r.text)));
    return found(changes ? 0.75 : 0.55, returned);
  },

  'object-with-state'(f) {
    if (f.kind !== 'class') return null;
    const own = f.sets.filter((s) => /^(this|self)\./.test(s.base));
    const changes = f.calls.filter((c) => /^(this|self)\./.test(c.on) && /^(push|pop|set|delete|add|append|remove|shift|put)$/.test(c.name));
    const methods = f.inner.length;
    return methods >= 2 && own.length + changes.length >= 2 ? found(0.6, [...own, ...changes]) : null;
  },

  /* What breaks in real apps. These rules see code that deals with a problem. When it doesn't,
     they say nothing: whether it should have is more than a rule can know. */

  'batch-loading'(f) {
    const queries = f.calls.filter((c) => LIST_OF_IDS.test(c.args) || (TAKES_LIST.test(c.name) && /\w/.test(c.args) && !WRITTEN_LIST.test(c.args)));
    // Not what's around a query, such as `$transaction(…)`
    const innermost = queries.filter((c) => !queries.some((other) => other.args.length < c.args.length && other.line >= c.line && other.end <= c.end && c.args.includes(other.args)));
    const asks = [...innermost.flatMap((c) => linesIn(f, c, LIST_OF_IDS)), ...lines(f, LIST_IN_SQL)];
    if (asks.length) {
      // Where the list was put together, or where what came back is filed by its id
      const lists = f.sets.filter((s) => s.isNew && /\bmap\(|\bnew (Map|Set)\(|\bset\(|values_list\(| for \w+ in /.test(s.value) && !/\bawait\b/.test(s.value));
      const collects = lists.filter((s) => asks.some((line) => mentions(lineAt(f, line), s.target)) || /^new Map\(|^\{.*: .* for /.test(s.value));
      return found(collects.length ? 0.8 : 0.6, [...asks, ...collects]);
    }
    // What belongs to each item comes along with the list: every post with its author
    const along = f.calls.filter((c) => /^(prefetch_related|select_related|selectinload|joinedload|subqueryload|leftJoinAndSelect)$/.test(c.name) || (c.name === 'findMany' && /\binclude: ?\{/.test(c.args)));
    const isOne = f.calls.some((c) => /^(get|get_object_or_404|first|one|one_or_none|getOne|scalar_one_or_none)$/.test(c.name));
    return isOne ? null : found(0.5, along.flatMap((c) => linesIn(f, c, /\binclude: ?\{/)));
  },

  'error-handling'(f) {
    const caught = [
      ...f.catches.filter((c) => c.kind === 'catch'),
      ...f.calls.filter((c) => c.name === 'catch' && c.on).map((c) => ({ ...c, what: '', body: c.args })),
    ];
    // Letting the same error through, or only writing it down, decides nothing
    const decides = caught.filter((c) => /\breturn\b(?! ?(err|error|e|ex)?;?\s*$)|\b(throw|raise) (?!\w+;?\s*$)\S|\bset\w*([eE]rror|[sS]tatus|[mM]essage)\w*\(|\.(status|sendStatus)\(|[eE]rror\w* ?=[^=]|\bnext\(\w/.test(c.body));
    const tellsApart = [
      ...decides.filter((c) => /\binstanceof\b|\.(code|name|status|statusCode)\b ?={2,3}|\bisinstance\(/.test(c.body) || (/\w/.test(c.what) && !/^[a-z_]\w*$|\b(Base|Runtime)?Exception\b|\bThrowable\b/.test(c.what))),
      ...lines(f, /\berrors\.(Is|As)\(|\berr ?[!=]= ?\w+\.Err[A-Z]\w*/),
    ];
    const cleansUp = f.catches.filter((c) => c.kind === 'finally' && c.body);
    // `fetch` doesn't fail when the server says no. Someone has to look.
    const looks = [...f.checks.filter((c) => c.then !== null && /!\w+(\.\w+)*\.ok\b|\.(status|status_code|StatusCode)\b ?(!==?|>=?) ?(\d|http\.)/.test(c.condition)), ...f.calls.filter((c) => c.name === 'raise_for_status')];
    const kinds = [decides, tellsApart, cleansUp, looks].filter((signs) => signs.length).length;
    return kinds ? found(0.4 + kinds * 0.1, [...decides, ...tellsApart, ...cleansUp, ...looks]) : null;
  },

  'race-condition'(f) {
    const waits = f.awaits.length > 0 || f.calls.some((c) => c.name === 'then');
    // What a function gives back is for later, like tidying up when nobody needs the answer anymore
    const isLater = (line: number) => f.inner.some((i) => i.isReturned && line >= i.line && line < i.line + i.text.split('\n').length);
    // Every search gets a number. If there's a newer one, this answer came too late.
    const counters = f.sets.filter((s) => s.key === null && s.operator === '+=' && s.value === '1' && !s.inLoop);
    const isLate = f.checks.filter((c) => {
      const [, a = '', b = ''] = /^([A-Za-z_][\w.]*) ?[!=]==? ?([A-Za-z_][\w.]*)$/.exec(c.condition) ?? [];
      return a !== b && counters.some((s) => s.target === a || s.target === b);
    });
    if (waits && isLate.length) return found(0.85, [...counters.filter((s) => isLate.some((c) => mentions(c.condition, s.target))), ...isLate]);
    const flags = f.sets.filter((s) => /^(true|false)$/.test(s.value) && isLater(s.line));
    const asked = f.checks.filter((c) => !isLater(c.line) && flags.some((s) => mentions(c.condition, s.target)));
    if (waits && asked.length) return found(0.8, [...asked, ...flags]);
    // Calling off the one before. Stopping after a while is a time limit and not this.
    const starts = f.calls.filter((c) => c.name === 'new AbortController');
    const stops = f.calls.filter((c) => c.name === 'abort' && !c.within.length && (isLater(c.line) || starts.some((s) => s.line > c.line)));
    if (starts.length && stops.length) return found(0.7, [...starts, ...stops]);

    const rows = lines(f, /\bFOR (NO KEY )?UPDATE\b|\b(select_for_update|with_for_update|lockForUpdate)\(|\bPESSIMISTIC_WRITE\b|\bLOCK\.UPDATE\b/);
    if (rows.length) return found(0.8, rows);
    const opens = f.calls.filter((c) => /^(unlock|Unlock|release)$/.test(c.name));
    const locks = f.calls.filter((c) => (/^(lock|Lock|tryLock)$/.test(c.name) || (c.name === 'acquire' && /lock|mutex/i.test(c.on))) && opens.some((o) => o.on === c.on));
    if (locks.length) return found(0.65, [...locks, ...opens.filter((o) => locks.some((c) => c.on === o.on))]);
    const alone = [...lines(f, /^\s*((public|protected|private|static|final) )*synchronized\b|^\s*(async )?with [^:]*\b\w*([lL]ock|[mM]utex)\w*(\(.*\))?( as \w+)?:/), ...f.calls.filter((c) => c.name === 'runExclusive')];
    if (alone.length) return found(0.65, alone);
    // `stock = stock - 1` inside the database, where nothing can come in between
    const atOnce = [
      ...f.calls.filter((c) => /^(update\w*|findOneAndUpdate|findByIdAndUpdate|upsert)$/.test(c.name)).flatMap((c) => insideOf(f, c, /\b(increment|decrement): |\$inc\b|\bF\(['"]\w+['"]\) ?[-+]/)),
      ...lines(f, /\bSET\b.*\b(\w+) ?= ?(\w+\.)?\1 ?[-+]|\b(compareAndSet|incrementAndGet|decrementAndGet|getAndIncrement|CompareAndSwap\w*)\(/),
    ];
    return found(0.5, atOnce);
  },

  'owner-check'(f) {
    // Leaving if it's someone else's. `=== me` is mostly about something else, like not following yourself.
    const compares = f.checks.filter((c) => c.kind === 'if' && leaves(f, c) && operandsOf(c.condition).some(([a, b]) => (isOwner(a) && isMe(b)) || (isOwner(b) && isMe(a))));
    // Asking for the id and the owner together: then somebody else's isn't found
    const queries = f.calls.filter((c) => QUERIES.test(c.name) && whereOf(c.args).some(hasIdAndOwner));
    const chains = f.calls.filter((c) => c.name === 'eq' && OWNER_FIELD.test(c.args) && c.on.split('.eq(').slice(1).some((args) => /^['"]id['"],/.test(args)));
    const byName = f.calls.filter((c) => /^(find|get|delete|exists|count)\w*ByIdAnd(User|Owner|Author|Account|Tenant|Team)\w*$/.test(c.name));
    const inSql = lines(f, new RegExp(`\\b${OWNER}_id ?= ?${SQL_VALUE} +(AND|and)\\b[^()]*\\bid ?= ?${SQL_VALUE}|\\bid ?= ?${SQL_VALUE} +(AND|and)\\b[^()]*\\b${OWNER}_id ?= ?${SQL_VALUE}`));
    return found(compares.length ? 0.75 : 0.65, [...compares, ...queries.flatMap((c) => linesIn(f, c, OWNER_FIELD)), ...chains, ...byName, ...inSql]);
  },

  'missing-values'(f) {
    const looked = f.sets.filter((s) => s.key === null && s.operator === '=' && (LOOKS_UP.test(s.value) || /^[\w.]+\[[\w.]+\]!?$|\w\?\.\w/.test(s.value)));
    const isMissing = ({ condition }: Check, target: string) => {
      const names = target.match(/[A-Za-z_]\w*/g)?.filter((name) => !/^(is|has|can|should|already)(?=[A-Z_])/.test(name)) ?? [];
      if (!names.length) return false;
      // In Go it's `ok` that says whether it's there: `user, ok := users[id]`
      const says = /^\w+, ?\w+$/.test(target) ? names.slice(-1) : names;
      const isNothing = new RegExp(`(^|[^\\w.])(${names.join('|')}) ?(={2,3} ?(null|undefined|nil)\\b|is None\\b)`);
      return isNothing.test(condition) || new RegExp(`(^|[^\\w.])(!|not )(${says.join('|')})(?![\\w.(\\[?])`).test(condition);
    };
    const checked = f.checks.filter((c) => c.kind === 'if' && leaves(f, c) && looked.some((s) => s.line <= c.line && isMissing(c, s.target)));
    const isEmpty = f.checks.filter((c) => c.kind === 'if' && leaves(f, c) && /^(![\w.?]+\.(length|size)|[\w.?]+\.(length|size)(\(\))? ?={2,3} ?0|len\([\w.]+\) ?== ?0|[\w.]*\.isEmpty\(\)|\w+\.isEmpty\([\w.]+\))$/.test(c.condition));
    const instead = lines(f, /\?\?(?!=) ?[^\s=]|\|\| ?(\[\]|\{\})|\.(orElse|getOrDefault|orElseGet|orElseThrow)\(|\bor (\[\]|\{\})/);
    // Filling in a setting is too small to be the idea of a function
    if (!checked.length && !isEmpty.length) return null;
    const kinds = [checked, isEmpty, instead].filter((signs) => signs.length).length;
    return found(0.4 + kinds * 0.1, [...checked, ...isEmpty, ...instead]);
  },

  transaction(f) {
    const starts = [
      ...f.calls.filter((c) => /^(\$?transaction|withTransaction|inTransaction|runInTransaction|runTransaction|Transaction)$/.test(c.name) && /=>|function|\bfunc\b|^\[/.test(c.args)),
      ...lines(f, /\btransaction\.atomic\b|@Transactional\b(?!.*readOnly ?= ?true)|\bBEGIN\b|\.(Begin|BeginTx|Beginx|beginTransaction|startTransaction)\(/),
    ];
    // `accounts[from] -= amount` is a change as well
    const changes = [...f.calls.filter(changesSomething), ...f.sets.filter((s) => /^[-+]=$/.test(s.operator) && /[.[]/.test(s.target))];
    // One change can't be left half done, unless it's one for each item
    if (!starts.length || (changes.length < 2 && !changes.some((c) => c.inLoop))) return null;
    const ends = lines(f, /\b(COMMIT|ROLLBACK)\b|\.([cC]ommit|[rR]ollback|commitTransaction|abortTransaction)\(/);
    return found(ends.length ? 0.85 : 0.75, [...starts, ...ends]);
  },

  idempotency(f) {
    const keys = lines(f, /idempotency[-_ ]?key/i);
    if (keys.length) return found(0.8, keys);
    // The same request, event or message again: `if (orders.has(requestId)) return orders.get(requestId)`
    const known = f.calls.filter(
      (c) =>
        /^(has|get|containsKey|contains|exists|findUnique|findFirst|findOne|find_one|first)$/.test(c.name) && ONLY_ONCE.test(c.args) &&
        f.checks.some((check) => check.line >= c.line && check.line <= c.line + 3 && check.then === 'return') &&
        f.calls.some((save) => save.line > c.line && /^(add|set|put|create|insert|insertOne|save|setex)$/.test(save.name) && ONLY_ONCE.test(save.args)),
    );
    if (known.length) return found(0.85, [...known, ...f.checks.filter((c) => known.some((k) => c.line >= k.line && c.line <= k.line + 3))]);
    const once = f.checks.filter((c) => c.kind === 'if' && c.then === 'return').flatMap((c) => {
      const marks = marksAsDone(f, c);
      return marks.length ? [c, ...marks] : [];
    });
    // Look for it, hand it back if it's there, and only then make a new one
    const existing = f.checks.filter(
      (c) =>
        c.then === 'return' && /^\w+$/.test(c.condition) &&
        f.sets.some((s) => s.target === c.condition && s.line < c.line && LOOKS_UP.test(s.value) && !/cache/i.test(s.target + s.value)) &&
        f.returns.some((r) => r.line >= c.line && r.line <= c.end && new RegExp(`^${escape(c.condition)}\\b(?!\\.)`).test(r.text)) &&
        f.calls.some((call) => call.line > c.line && /^(create|insert|save|insertOne|add)$/.test(call.name) && changesSomething(call)),
    );
    if (once.length || existing.length) return found(0.65, [...once, ...existing]);
    // The database skips what is there already
    return found(0.6, lines(f, /\b(ON CONFLICT|on conflict)\b.*\b(DO NOTHING|do nothing)\b|\bINSERT (OR )?IGNORE\b|\b(ignore_conflicts ?= ?True|skipDuplicates: ?true)\b|\bonConflictDoNothing\(/));
  },

  pagination(f) {
    const jumps = lines(f, /\(\w*[pP]age\w*(\.\w+)? ?- ?1\)? ?\* ?[\w.]+|\b\w*[pP]age(Index|Num(ber)?|No)? ?\* ?[\w.]*([sS]ize|[lL]imit|[pP]er_?[pP]age|PAGE_SIZE)\b/);
    const called = (names: RegExp) => f.calls.filter((c) => names.test(c.name) && c.args);
    const queries = f.calls.filter((c) => QUERIES.test(c.name));
    const skips = [...called(/^(skip|offset|setFirstResult|startAfter)$/), ...queries.flatMap((c) => insideOf(f, c, /\b(skip|offset|cursor)\b(?=[ :=,}])/)), ...lines(f, /\bOFFSET\b|\boffset [$?:%{]/)];
    const takes = [...called(/^(limit|take|setMaxResults)$/), ...queries.flatMap((c) => insideOf(f, c, /\b(take|limit)\b(?=[ :=,}])/)), ...lines(f, /\bLIMIT\b|\blimit [$?:%{]/)];
    const more = lines(f, /\b(next_?[cC]ursor|end_?[cC]ursor|has_?[mM]ore|has_?[nN]ext(_?[pP]age)?|next_?[pP]age_?[tT]oken|NextPageToken|totalPages|total_pages)\b/);
    if (skips.length && takes.length) return found(more.length || jumps.length ? 0.8 : 0.65, [...jumps, ...skips, ...takes, ...more]);
    if (jumps.length || (more.length && takes.length)) return found(0.65, [...jumps, ...takes, ...more]);
    const ready = [...called(/^(paginate|new Paginator|Paginator|paginate_queryset|startPage)$/), ...f.calls.filter((c) => c.on === 'PageRequest' && c.name === 'of')];
    return found(0.55, ready);
  },
};

/* ── Words that the rules for real apps look for ───────────────────── */

/** What something can be looked up by. `status` or `type` would be a filter. */
const KEY = String.raw`\w*(?:[iI][dD]|pk|[sS]lug|[cC]ode|[eE]mail|[uU]uid|[hH]ash)`;
/** A list that was put together, unlike `['PAID', 'SENT']` or `OPEN_STATES` */
const LIST = String.raw`(?!\[ ?(?!\.\.\.)|[A-Z][A-Z\d_]+\b)[\w.[(]`;
const LIST_OF_IDS = new RegExp(
  `\\b(${KEY}|key|name)s?['"]?: ?\\{ ?['"]?(in|\\$in|\\[Op\\.in\\])['"]?: ?${LIST}|\\b\\w+__in ?= ?(?![[(] ?['"\\d]|[A-Z][A-Z\\d_]+\\b)\\w|\\b${KEY}s?\\.in_\\((?![[(])|\\b(In|inArray)\\((\\w+\\.${KEY}, ?)?${LIST}`,
);
const TAKES_LIST = /^(whereIn|in_bulk|findAllById|findAllByIds|selectBatchIds|listByIds|loadMany|(and|(find|findAll|get|delete)By)\w*(Id|Code|Slug|Email|Sn)s?In)$/;
/** `Arrays.asList(1, 2)` or `["a", "b"]` */
const WRITTEN_LIST = /^[[(] ?['"\d]|, ?\[ ?['"\d]|asList\(['"\d]/;
const LIST_IN_SQL = new RegExp(`\\b${KEY}["\`]? ?(= ?ANY ?\\(|(IN|in) ?(\\( ?([$?:]|%s|["'] ?\\+)|%s|\\?|:\\w))`);

/** Calls that ask a database for something, or have it change something. In the browser, `deleteNoteMutation` only sends a request. */
const QUERIES = /^(?!\w*Mutation$)(find\w*|get|get_object_or_404|get_or_404|filter|filter_by|exclude|where|select|query|update\w*|delete\w*|count|exists|aggregate|list|and)$/;
const OWNER = '(?:user|owner|author|creator|customer|member|account|tenant|team|org|organization|workspace)';
const OWNER_FIELD = new RegExp(`(?<!where: \\{ )\\b(${OWNER}(_?[iI][dD])?|created_?[bB]y(_?[iI]d)?)\\b`);
/** `$1`, `?`, `:id`, `@id` or `%s` */
const SQL_VALUE = String.raw`[$?:%@][\w({.[\])}]*`;

/** Getting one thing that might not be there */
const LOOKS_UP = /^(await )?[\w.$?!()[\]]*\b(find|findFirst|findUnique|findOne|findBy\w+|find_by\w*|find_one|get|getItem|get[A-Z]\w*By\w+|first|one_or_none|scalar_one_or_none|fetchone|querySelector|getElementById|match|exec|maybeSingle|selectOne|selectByPrimaryKey|lookup)\(|\.(first|one_or_none|scalar_one_or_none|fetchone|maybeSingle)\(\)$/;

/** Calls that change something that stays */
const CHANGES = /^(create|update|upsert|delete|insert|save|remove|destroy|bulk_|increment|decrement|increase|decrease|deduct|persist|store|Create|Update|Upsert|Delete|Insert|Save|Remove|Exec)(?!Query|Criteria|Context)/;

/** What only counts once, however often it comes in */
const ONLY_ONCE = /\b\w*(request|event|message|webhook|delivery|payment|charge|dedupe?)\w*\.?_?([iI][dD]|[kK]ey)\b|\bnonce\b/;
/** Names that say that something has happened, or is happening right now */
const IS_DONE = /submitting|saving|sending|loading|pending|processing|running|busy|in_?flight|started|initiali[sz]ed|installed|registered|done|finished|sent|processed|handled|stopped|closed/i;

/* ── Helpers ───────────────────────────────────────────────────────── */

function found(confidence: number, places: readonly (number | { line: number } | undefined)[]) {
  return places.length ? { confidence, lines: places.map((p) => (typeof p === 'object' ? p.line : p)) } : null;
}

/** Lines of the function that match, as line numbers of the file */
function lines(f: Facts, pattern: RegExp): number[] {
  return f.code.split('\n').flatMap((line, i) => (pattern.test(line) ? [f.start + i] : []));
}

/** The lines of something long that match */
function insideOf(f: Facts, { line, end }: { line: number; end: number }, pattern: RegExp): number[] {
  return lines(f, pattern).filter((n) => n >= line && n <= end);
}

/** The same, or where it starts if what matches goes over several lines */
function linesIn(f: Facts, place: { line: number; end: number }, pattern: RegExp): number[] {
  const inside = insideOf(f, place, pattern);
  return inside.length ? inside : [place.line];
}

/** Whether a check ends the function when it's true, even if it does something else first */
function leaves(f: Facts, check: Check): boolean {
  if (check.then) return check.then === 'return' || check.then === 'throw';
  return [...f.throws, ...f.returns.map((r) => r.line)].some((line) => line >= check.line && line <= check.end);
}

/** Both sides of each “is not the same” in a condition */
function operandsOf(condition: string): [string, string][] {
  const TERM = String.raw`[\w.$?!()[\]]+`;
  const signs = [...condition.matchAll(new RegExp(`(${TERM}) ?(?:!==?|<>) ?(${TERM})`, 'g'))];
  const methods = [...condition.matchAll(new RegExp(`!(?:Objects\\.equals\\()?(${TERM}?)(?:\\.equals\\(|, ?)(${TERM})\\)`, 'g'))];
  return [...signs, ...methods].map(([, a, b]) => [tidy(a!), tidy(b!)]);
}

/** `note.userId` for `String(note.userId)` or `note!.userId.toString()` */
function tidy(term: string): string {
  return term.replace(/^\(+|\)+$/g, '').replace(/^(String|str|int|Number)\(/, '').replace(/\.(toString|toHexString|valueOf)\(?$/, '').replace(/[?!()]/g, '');
}

function isOwner(term: string): boolean {
  return new RegExp(`\\.(get)?(\\w*${OWNER}(_?id)?|created_?by(_?id)?)(\\.(get)?_?id)?$`, 'i').test(term) && !/^(req|request|session|auth|ctx|context|this|self)\b/.test(term);
}

/** Whoever is asking: `session.user.id`, `currentUser` or just `userId` */
function isMe(term: string): boolean {
  return /(^|\.)(\w*(session|auth|viewer|actor|principal|current_?user|login_?user|request)\w*|me|user|user_?id|uid)((\.\w+)*\.(get)?_?(id|uid|sub|pk))?$/i.test(term);
}

/** `if (isSending) return;`, and then `isSending = true`. Or the same with a status, or the time something was done. */
function marksAsDone(f: Facts, check: Check): (Assignment | Call)[] {
  const [, name = '', status] = /^(?:\w+[.?]+)*?(?:get)?(\w+(?:\.current)?)(?:\(\))?(?: ?={2,3} ?(['"][\w-]+['"]|[\w.]*[A-Z][\w.]*))?$/.exec(check.condition) ?? [];
  const isTime = /(At|_at)$/.test(name);
  // The type of something says what it is, and not what has happened to it
  if (!name || /^(type|kind)$/.test(name) || (!status && !isTime && !IS_DONE.test(name))) return [];
  const value = status ? escape(status) : isTime ? String.raw`(new Date|Date\.now|now|timezone\.now|datetime|time\.Now)\b.*` : '(true|True)';
  const setter = `set${name.replace(/^is(?=[A-Z])/, '')}`.toLowerCase();
  return [
    ...f.sets.filter((s) => s.line > check.line && new RegExp(`(^|\\.)${escape(name)}$`).test(s.target) && new RegExp(`^${value}$`).test(s.value)),
    ...f.calls.filter(
      (c) =>
        c.line > check.line &&
        ((c.name.toLowerCase().replace(/^setis/, 'set') === setter && new RegExp(`^${value}$`).test(c.args)) || new RegExp(`\\b${escape(name)}['"]?: ?${value}`).test(c.args)),
    ),
  ];
}

function changesSomething({ name, on, args }: Call): boolean {
  // `note.save()` needs nothing, `createFilter()` only makes something to work with
  if (CHANGES.test(name)) return args !== '' || /^(save|delete|remove|destroy)$/i.test(name);
  if (name === 'add') return /session|repository/i.test(on);
  return /^(exec|query|execute|\$executeRaw)/i.test(name) && /\b(INSERT|UPDATE|DELETE|insert into|update|delete from)\b/.test(args);
}

/** What a query asks for: the `where` of Prisma, the first object of Mongoose, or named arguments in Python */
function whereOf(args: string): Map<string, string>[] {
  const where = /\bwhere: ?(?=\{)/.exec(args);
  if (where) return [fieldsOf(args.slice(where.index + where[0].length))];
  return [fieldsOf(args)];
}

/** `id` and `userId` with their values, for `{ id, userId: user.id }`, `id=id, user=user` or `eq(note.id, id), eq(note.userId, me)` */
function fieldsOf(text: string): Map<string, string> {
  const isObject = text.startsWith('{');
  const fields = new Map<string, string>();
  let depth = 0;
  let part = '';
  const save = () => {
    const [, name, value] = /^['"]?([\w$]+)['"]?(?: ?[:=] ?(?!=)(.*))?$/.exec(part.trim()) ?? /^(?:eq\()?\w+\.(\w+)(?: ?==|,) ?(.*?)\)?$/.exec(part.trim()) ?? [];
    if (name && (value || isObject)) fields.set(name, value ?? name);
    part = '';
  };
  for (const letter of isObject ? text.slice(1) : text) {
    if (depth === 0 && letter === ',') save();
    else if (depth === 0 && /[}\])]/.test(letter)) break;
    else {
      part += letter;
      depth += /[{[(]/.test(letter) ? 1 : /[}\])]/.test(letter) ? -1 : 0;
    }
  }
  save();
  return fields;
}

function hasIdAndOwner(fields: Map<string, string>): boolean {
  const has = (name: RegExp) => [...fields].some(([field, value]) => name.test(field) && !/^(\{|\[|true$|false$|null$|None$|undefined$)/.test(value));
  return has(/^(_?id|pk|uuid|slug|code)$/) && has(new RegExp(`^(${OWNER}(_?id)?|created_?by(_?id)?)$`, 'i'));
}

function lineAt(f: Facts, line: number): string {
  return f.code.split('\n')[line - f.start] ?? '';
}

/** Calls of a function inside this one to itself */
function innerCallsItself(f: Facts): Call[] {
  return f.inner.flatMap((inner) => {
    const { name, line, text } = inner;
    const end = line + text.split('\n').length - 1;
    return name ? f.calls.filter((c) => c.name === name && !c.on && c.line >= line && c.line <= end) : [];
  });
}

/** Whether a total begins as a number, as opposed to text that gets longer */
function startsAtNumber(f: Facts, set: Assignment): boolean {
  const start = f.sets.find((s) => s.base === set.base && s.operator === '=' && s.line <= set.line);
  return start ? isNumber(start.value) : !/['"`]/.test(set.value) && /total|sum|count|score|amount|price|balance/i.test(set.base);
}

/** Whether a check compares a variable with what it's then set to */
function compared(condition: string, set: Assignment): boolean {
  const value = set.value.replace(/[()]/g, '');
  return condition.replace(/[()]/g, '').includes(value) || value.split(/\W+/).some((word) => word.length > 1 && mentions(condition, word));
}

/** What a loop calls the things it goes through: `name` and `age` in `for (const [name, age] of ages)` */
function itemNames({ head }: Loop): string[] {
  const names = /\bfor\b[\s(]*(.*?)( of | in |:?= ?range\b| ?: )/.exec(head)?.[1] ?? '';
  return names.match(/[A-Za-z_]\w*/g)?.filter((name) => !/^(const|let|var|final|await|async)$/.test(name)) ?? [];
}

/** `user` in `(user) => …` */
function firstParam(callback: string): string {
  return /^(?:async )?(?:function ?\w* ?)?\(?[{[]? ?(\w+)/.exec(callback)?.[1] ?? '';
}

/** What you do to someone who listens */
const TELLS = /^(on[A-Z_]\w*|(handle|notify|update|callback|listener|handler)\w*|call|apply|next|emit|dispatch|receive|invoke|run|accept|fn|cb)$/i;

/** Whether a call with a name such as `join` works on text, and not on paths, threads or pages */
function isAboutText({ name, on, args }: Call): boolean {
  if (/(^|\.)(path|filepath)$/i.test(on)) return false;
  // `", ".join(words)` in Python, `words.join(', ')` in JavaScript
  if (name === 'join') return on !== '' && (/^[furb]*['"`]/.test(on) || /^['"`]/.test(args));
  // `router.replace('/login')` goes to another page
  if (name === 'replace' || name === 'replaceAll') return args.includes(',');
  // Databases and Python have an `exec` too
  if (name === 'exec') return args !== '' && /(^|_)(re|RE)$|[a-z]Re$|[rR]eg_?[eE]x|REG_?EX|[pP]attern|PATTERN|[rR]x$|\/[a-z]*$/.test(on);
  return true;
}

/** Whether a search looks through another list for each item, and not through the item itself */
function goesThrough(f: Facts, call: Call): boolean {
  if (call.on.includes('(') || /['"`]/.test(call.on) || !call.on) return false;
  const [root = ''] = call.on.split(/[.?[]/);
  const items = [...f.loops.flatMap(itemNames), ...f.calls.filter((c) => EACH_CALLS.test(c.name)).map((c) => firstParam(c.args))];
  if (items.includes(root)) return false;
  // Looking for a word in a fixed list is quick enough not to matter
  return f.params.includes(root) || f.sets.some((s) => s.base === root && !/^\[['"\d]/.test(s.value));
}

/** `{ a: 1, b: 2 }`. In two steps, because a single pattern takes hours on a table of a thousand lines. */
function isWrittenTable(value: string): boolean {
  return /^\{[^:]*:[^,]*,[^:]*:/.test(value) && /\}( as const)?$/.test(value);
}

function mentions(text: string, name: string): boolean {
  return new RegExp(`(^|[^\\w.])${escape(name)}\\b`).test(text);
}

function isNumber(text: string): boolean {
  return /^-?[\d_.]+$/.test(text);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
