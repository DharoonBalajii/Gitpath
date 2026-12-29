import { describe, expect, it } from 'vitest';
import { asCode, splitCode } from '../utils/code';
import { findBug } from './find-bug';
import bank from './patterns/bank.json';
import type { PatternBank } from './patterns/build';
import { PATTERNS } from './patterns/catalogue';
import type { LogicRun } from './questions';
import { possibleEdits } from './run/edits';
import { makeRunnable } from './run/probe';
import { run } from './run/sandbox';

const lineOf = (option: string) => Number(/^Line (\d+): /.exec(option)![1]);

describe('the bugs in the library', () => {
  /** With the code as it was before the mistake */
  const bugs = Object.entries(bank as unknown as PatternBank).flatMap(([id, { run: { code: right }, questions }]) =>
    questions.flatMap((q) => (q.bug ? [[id, { q, right, ...q.bug }] as const] : [])),
  );

  it('are there for every idea, with the answer in different places', () => {
    expect(new Set(bugs.map(([id]) => id))).toEqual(new Set(PATTERNS.map((p) => p.id)));
    for (const place of [0, 1, 2, 3]) expect(bugs.filter(([, { q }]) => q.answer === place).length).toBeGreaterThan(bugs.length / 10);
  });

  it.each(bugs)('have one mistake in the code, on the line that is the answer: %s', (_, { q, right, code }) => {
    const [lines, before] = [code.split('\n'), right.split('\n')];
    const [line, ...more] = lines.flatMap((text, i) => (text === before[i] ? [] : [i + 1]));
    expect(lines).toHaveLength(before.length);
    expect(more).toEqual([]);
    expect(lineOf(q.options[q.answer]!)).toBe(line);
    expect(q.explanation).toContain(`Line ${line} should be ${asCode(before[line! - 1]!.trim())}.`);
    for (const option of q.options) expect(option).toBe(`Line ${lineOf(option)}: ${lines[lineOf(option) - 1]!.trim()}`);
  });

  // The code as people read it, without probes
  it.each(bugs)('make the difference that the example shows: %s', async (_, { right, code, symptom }) => {
    expect((await run(right, symptom.call)).outcome).toEqual({ kind: 'value', text: symptom.expected });
    expect((await run(code, symptom.call)).outcome).toEqual(symptom.actual);
    expect(symptom.actual.text).not.toBe(symptom.expected);
  });

  it.each(bugs)('can’t be fixed on another line that is an option: %s', async (_, { q, code, symptom }) => {
    const others = q.options.filter((_, i) => i !== q.answer).map(lineOf);
    for (const fix of possibleEdits(code, 'javascript', ['boundary', 'swap', 'missing', 'slip', 'opposite', 'nudge'])) {
      if (!others.includes(fix.line)) continue;
      const { outcome } = await run(makeRunnable(fix.code, 'javascript').probed, symptom.call);
      expect(outcome.text, `line ${fix.line}: ${fix.after}`).not.toBe(symptom.expected);
    }
  });
});

describe('a bug in someone’s own code', () => {
  const follow = async (source: string, ...calls: string[]): Promise<LogicRun> => {
    const code = makeRunnable(source);
    const samples = [];
    for (const call of calls) samples.push({ call, label: '', trace: await run(code.probed, call) });
    return { ...code, samples };
  };

  it('comes with what is needed to find it', async () => {
    const code = await follow(
      'export function total(prices: number[]): number {\n  let sum = 0;\n  for (const price of prices) {\n    sum += price;\n  }\n  return sum;\n}',
      'total([3, 4])',
    );
    expect(await findBug(code)).toMatchObject({
      kind: 'FIND_BUG',
      options: ['Line 2: let sum = 0;', 'Line 3: for (const price of prices) {', 'Line 4: sum = price;', 'Line 6: return sum;'],
      answer: 2,
      notes: [
        'Everything is still right after line 2.',
        'Every time line 3 runs, everything is still right.',
        null,
        'Something has already gone wrong before line 6.',
      ],
      explanation: 'Line 4 should be `sum += price;`. With the mistake, `sum` is `4` instead of `7` when `price` is `4`.',
      bug: { code: code.code.replace('+=', '='), symptom: { call: 'total([3, 4])', expected: '7', actual: { kind: 'value', text: '4' } } },
    });
  });

  it.each([
    [
      'a check that lets one too many through',
      'function pages(items, size) {\n  const result = [];\n  for (let i = 0; i < items.length; i += size) {\n    const page = items.slice(i, i + size);\n    result.push(page);\n  }\n  return result;\n}',
      'pages([1, 2, 3, 4], 2)',
      'Line 3 should be `for (let i = 0; i < items.length; i += size) {`. With the mistake, the check comes to `true` instead of `false` when `items` is `[1, 2, 3, 4]`, `size` is `2` and `i` is `4`.',
    ],
    [
      'something left out',
      "async function greet(load) {\n  const name = await load();\n  const text = 'Hi ' + name;\n  return text;\n}",
      'greet(async () => "Ana")',
      'Line 2 should be `const name = await load();`. Without `await`, `name` is `a promise` instead of `"Ana"`.',
    ],
    [
      'something that also changes under another name',
      'function deposit(accounts, name, amount) {\n  const account = accounts[name];\n  const before = account.total;\n  account.total += amount;\n  return accounts;\n}',
      'deposit({ ana: { total: 5 }, bo: { total: 7 } }, "bo", 3)',
      'Line 4 should be `account.total += amount;`. With the mistake, `accounts` is `{ ana: { total: 5 }, bo: { total: 3 } }` instead of `{ ana: { total: 5 }, bo: { total: 10 } }` when `amount` is `3`.',
    ],
    [
      'only when things happen',
      'async function wait() {\n  const start = Date.now();\n  await new Promise((done) => setTimeout(() => done(), 500));\n  const end = Date.now();\n  return end - start;\n}',
      'wait()',
      'Line 3 should be `await new Promise((done) => setTimeout(() => done(), 500));`. Without `() =>`, that runs right away instead of later.',
    ],
    [
      'a list that is no copy',
      'function rank(scores) {\n  const sorted = [...scores];\n  sorted.sort((a, b) => b - a);\n  const place = sorted.indexOf(scores[0]);\n  return place;\n}',
      'rank([5, 9, 7])',
      'Line 2 should be `const sorted = [...scores];`. Without `...`, that’s the same list and not a copy, so later changes show up there too.',
    ],
    [
      'what an error says',
      "function refuse(age) {\n  const start = 'Wait ';\n  throw new Error(start + (18 - age) + ' years');\n}\nfunction admit(age) {\n  try {\n    return refuse(age);\n  } catch (error) {\n    const text = error.message;\n    return text;\n  }\n}",
      'admit(10)',
      'Line 3 should be `throw new Error(start + (18 - age) + \' years\');`. With the mistake, the error is `Error: Wait 28 years` instead of `Error: Wait 8 years` when `age` is `10` and `start` is `"Wait "`.',
    ],
    [
      'with what a small function had to work with, but not with what it has changed by then',
      'function afterTwo(rows) {\n  const known = [];\n  const names = rows.map((row) => row.trim());\n  return names.filter((name) => !known.includes(name) && known.push(name) > 2);\n}',
      "afterTwo(['Ana', 'Bo ', 'Ana', 'Cy'])",
      'Line 4 should be `return names.filter((name) => !known.includes(name) && known.push(name) > 2);`. With the mistake, the check comes to `true` instead of `false` when `names` is `["Ana", "Bo", "Ana", "Cy"]` and `name` is `"Bo"`.',
    ],
    [
      'with variables, and not with properties of the same name',
      "function total(items) {\n  let sum = 0;\n  let count = 0;\n  for (const item of items) {\n    sum += item.count * item.price;\n    count += 1;\n  }\n  return sum + ' for ' + count;\n}",
      'total([{ price: 4, count: 2 }, { price: 3, count: 3 }])',
      'Line 5 should be `sum += item.count * item.price;`. With the mistake, `sum` is `2` instead of `8` when `item` is `{ price: 4, count: 2 }`.',
    ],
    [
      'with the variables of that call, even if another one has started since',
      "async function save(item, saved) {\n  const text = await Promise.resolve(item.name);\n  saved.push(text + ' ' + item.count * item.price);\n}\nasync function saveAll(items) {\n  const saved = [];\n  for (const item of items) {\n    save(item, saved);\n  }\n  const count = items.length;\n  await new Promise((done) => setTimeout(done, 10));\n  return saved;\n}",
      "saveAll([{ name: 'mug', count: 1, price: 5 }, { name: 'pen', count: 3, price: 2 }])",
      'Line 3 should be `saved.push(text + \' \' + item.count * item.price);`. With the mistake, `saved` is `["mug 1"]` instead of `["mug 5"]` when `item` is `{ name: "mug", count: 1, price: 5 }` and `text` is `"mug"`.',
    ],
    [
      'without comparing two calls, if one fails and the other goes on',
      "async function nameOf(id, load) {\n  const name = (await load(id - 1)).name.trim();\n  return name;\n}\nasync function names(load) {\n  const first = nameOf(2, load);\n  const second = nameOf(1, load);\n  const both = await Promise.all([first, second]);\n  return both.join(', ');\n}",
      "names(async (id) => [{ name: 'Ana' }, { name: 'Bo' }][id])",
      'Line 2 should be `const name = (await load(id - 1)).name.trim();`.',
    ],
    [
      'the wrong thing at the very end',
      'function lastItems(list, count) {\n  const size = list.length;\n  const start = size - count;\n  const items = list.slice(start);\n  return items;\n}',
      'lastItems([1, 2, 3, 4], 2)',
      'Line 5 should be `return items;`. Everything goes right until then.',
    ],
  ])('says what goes wrong: %s', async (_, code, call, explanation) => {
    expect((await findBug(await follow(code, call)))?.explanation).toBe(explanation);
  });

  /** What someone reads who picks that line, with null for the line with the mistake */
  it.each([
    [
      'the error shows up further down',
      'function groupByDay(orders) {\n  const groups = {};\n  for (const order of orders) {\n    if (!groups[order.day]) groups[order.day] = [];\n    groups[order.day].push(order.item);\n  }\n  return groups;\n}',
      'groupByDay([{ day: "mon", item: "mug" }])',
      {
        2: 'Everything is still right after line 2.',
        3: 'Everything is still right after line 3.',
        4: null,
        5: 'The error shows up in line 5, but something has already gone wrong before that.',
      },
    ],
    [
      'a function calls the one with the mistake',
      "function check(age) {\n  if (age < 18) throw new Error('Too young');\n  return 'Welcome';\n}\nfunction admit(age) {\n  try {\n    return check(age);\n  } catch (error) {\n    return error.message;\n  }\n}",
      'admit(10)',
      {
        2: null,
        3: 'Something has already gone wrong before line 3.',
        7: 'It goes wrong in the code that line 7 calls.',
        9: 'The code never gets to line 9 here.',
      },
    ],
    [
      'an error ends a line halfway',
      'function attempt(work, tries) {\n  let failed = 0;\n  for (let i = 0; i < tries; i++) {\n    try {\n      const result = work(i);\n      return { result, failed };\n    } catch (error) {\n      failed += 1;\n    }\n  }\n  return { result: null, failed };\n}',
      'attempt((i) => { if (i < 2) throw new Error("busy"); return i * 10; }, 2)',
      {
        2: 'Everything is still right after line 2.',
        3: null,
        5: 'The first time line 5 starts, everything is still right.',
        8: 'Every time line 8 runs, everything is still right.',
      },
    ],
    [
      'the mistake is in a piece of a longer statement',
      'function bill(items, tip) {\n  const paid = items\n    .filter((item) => !item.free)\n    .map((item) => item.price * item.count);\n  const sum = paid.reduce((a, b) => a + b, 0);\n  return sum + tip;\n}',
      'bill([{ price: 4, count: 2 }, { price: 3, count: 1, free: true }], 1)',
      {
        3: 'Everything is still right after line 3.',
        4: null,
        5: 'Something has already gone wrong before line 5.',
        6: 'Something has already gone wrong before line 6.',
      },
    ],
    [
      'a line has two statements',
      "function label(names) {\n  const shown = [];\n  if (names.length > 0) shown.push(names[0]);\n  const more = names.length - 1;\n  const text = shown.join() + ' +' + more;\n  return text;\n}",
      'label(["Ana", "Bo", "Cy"])',
      {
        2: 'Everything is still right after line 2.',
        3: 'Everything is still right after line 3.',
        4: null,
        5: 'Something has already gone wrong before line 5.',
      },
    ],
    [
      'the same function runs twice at the same time',
      "let latest = 0;\nlet shown = '';\nconst search = (text) =>\n  new Promise((done) => setTimeout(() => done('Results for ' + text), 600 / text.length));\nasync function onType(text) {\n  const turn = ++latest;\n  const results = await search(text);\n  if (turn !== latest) return;\n  shown = results;\n}",
      'Promise.all([onType("ca"), onType("cat")]).then(() => shown)',
      {
        4: 'The first time line 4 runs, everything is still right.',
        6: 'Every time line 6 runs, everything is still right.',
        7: 'Everything is still right when line 7 starts.',
        8: null,
      },
    ],
    [
      'a function that waited calls the one with the mistake',
      "async function label(id, load) {\n  const name = tidy(await load(id - 1));\n  return id + ' ' + name;\n}\nfunction tidy(user) {\n  const text = user.name.trim();\n  return text.toUpperCase();\n}\nasync function labels(load) {\n  const first = label(1, load);\n  const second = label(2, load);\n  const both = await Promise.all([first, second]);\n  return both.join(', ');\n}",
      "labels(async (id) => [{ name: 'ana ' }, { name: 'bo' }][id])",
      {
        2: 'It goes wrong in the code that line 2 calls.',
        6: 'The first time line 6 runs, everything is still right.',
        7: null,
        12: 'Everything is still right when line 12 starts.',
      },
    ],
    [
      'another line runs while the one with the mistake waits, and that isn’t clear',
      "async function nameOf(id, load) {\n  const person = await load(id - 1);\n  return person.name;\n}\nasync function getNames(load) {\n  const first = nameOf(1, load);\n  const second = nameOf(2, load);\n  const both = await Promise.all([first, second]);\n  return both.join(', ');\n}",
      "getNames(async (id) => [{ name: 'Ana' }, { name: 'Bo' }, { name: 'Cy' }][id])",
      {
        2: null,
        3: 'Something has already gone wrong before line 3.',
        8: null,
        9: 'Something has already gone wrong before line 9.',
      },
    ],
    [
      'one of two calls fails, and it isn’t clear which',
      "async function nameOf(id, load) {\n  const name = (await load(id - 1)).name.trim();\n  return name;\n}\nasync function names(load) {\n  const first = nameOf(2, load);\n  const second = nameOf(1, load);\n  const both = await Promise.all([first, second]);\n  return both.join(', ');\n}",
      "names(async (id) => [{ name: 'Ana' }, { name: 'Bo' }][id])",
      { 2: null, 3: null, 8: null, 9: null },
    ],
    [
      'the call is in a line further down in the statement',
      "function wordCounts(text) {\n  const rows = text.split(';');\n  return rows\n    .filter((row) => row)\n    .map((row) => {\n      const words = row.split(' ');\n      return words.length + 1;\n    });\n}",
      "wordCounts('a b;;c')",
      {
        2: 'Everything is still right after line 2.',
        3: 'Everything is still right when line 3 starts.',
        4: 'Everything is still right when line 4 starts.',
        7: null,
      },
    ],
    [
      'the line was done, and it fails later',
      'function later(action, ms) {\n  let count = 0;\n  return (value) => {\n    count += 1;\n    setTimeout(() => action(value), ms);\n  };\n}',
      'const got = []; const send = later((text) => got.push(text), 10); send("a"); send("b"); new Promise((done) => setTimeout(() => done(got), 50))',
      {
        2: 'Everything is still right after line 2.',
        3: 'Everything is still right after line 3.',
        4: 'The first time line 4 runs, everything is still right.',
        5: null,
      },
    ],
  ])('says how things stand at the other lines when %s', async (_, code, call, notes) => {
    const q = await findBug(await follow(code, call));
    expect(Object.fromEntries(q!.options.map((option, i) => [lineOf(option), q!.notes[i]]))).toEqual(notes);
  });

  it('is never said to be at the top of a function that prints something first', async () => {
    const code = "function price(amount, count) {\n  console.log('price');\n  const sum = amount * count;\n  return sum + 2;\n}";
    const q = await findBug(await follow(code, 'price(5, 3)'));
    expect(q!.options.map(lineOf)).toEqual([2, 3, 4]);
  });

  it('can be in code with backticks of its own', async () => {
    const line = "return `${days} ${days === 1 ? 'day' : 'days'}`;";
    const code = `function wait(hours) {\n  const days = Math.round(hours / 24);\n  if (hours < 24) return 'today';\n  ${line}\n}`;
    const q = await findBug(await follow(code, 'wait(24)'), 3);
    expect(q!.options[q!.answer]).toBe("Line 4: return `${days} ${days === 1 ? 'days' : 'day'}`;");
    expect(splitCode(q!.explanation).slice(0, 3)).toEqual(['Line 4 should be ', line, '. Everything goes right until then.']);
  });

  it('isn’t on a line that another question was about, if there’s a choice', async () => {
    const code = await follow(
      "function cost(items, coupon) {\n  let sum = 0;\n  for (const item of items) {\n    sum += item.price * item.count;\n  }\n  if (coupon === 'HALF') sum = sum / 2;\n  return sum;\n}",
      'cost([{ price: 10, count: 2 }, { price: 5, count: 1 }], "HALF")',
    );
    const lines = [];
    for (const asked of [4, 6]) {
      const q = await findBug(code, asked);
      lines.push(lineOf(q!.options[q!.answer]!));
    }
    expect(lines).toEqual([6, 4]);
  });

  it('is the same every time', async () => {
    const code = await follow(PATTERNS[0]!.example.code, ...PATTERNS[0]!.example.samples.map((s) => s.call));
    expect(await findBug(code)).toEqual(await findBug(code));
  });

  it('isn’t asked about if another line could be the wrong one just as well', async () => {
    // It ends up one too far. That can come from any of the three lines.
    const code = 'function middle(list) {\n  const last = list.length - 1;\n  const half = Math.floor(last / 2);\n  return list[half];\n}';
    expect(await findBug(await follow(code, 'middle(["a", "b"])'))).toBeNull();
  });

  it.each([
    ['one line', 'const double = (n) => n * 2;', 'double(4)'],
    ['nothing that comes out', 'function noop() {}', 'noop()'],
    ['nothing to get wrong', "function hello() {\n  const text = 'Hello';\n  const mark = '!';\n  const all = text + mark;\n  return all;\n}", 'hello()'],
    ['only an error to show', 'function check(age) {\n  const min = 18;\n  if (age < min) {\n    throw new Error("Too young");\n  }\n  return "ok";\n}', 'check(3)'],
  ])('isn’t asked about in code with %s', async (_, code, call) => {
    expect(await findBug(await follow(code, call))).toBeNull();
  });
});
