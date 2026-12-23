import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../patterns/catalogue';
import { makeRunnable } from '../run/probe';
import { run } from '../run/sandbox';
import { bundle } from './bundle';
import { dedent, findLogic, isOwnCode } from './select';

const tally = 'function tally(words) {\n  const counts = {};\n  for (const word of words) {\n    counts[word] = (counts[word] ?? 0) + 1;\n  }\n  return counts;\n}\n';

describe('choosing what to teach', () => {
  it.each([
    ['src/lib/cart.ts', true],
    ['app/api/orders/route.ts', true],
    ['service/report.py', true],
    ['node_modules/lodash/map.js', false],
    ['src/cart.test.ts', false],
    ['tests/test_cart.py', false],
    ['components/ui/button.tsx', false],
    ['next.config.js', false],
    ['dist/app.min.js', false],
    ['types/env.d.ts', false],
    ['README.md', false],
  ])('%s: %s', (path, expected) => expect(isOwnCode(path)).toBe(expected));

  it('prefers different ideas to more of the same', async () => {
    const files = PATTERNS.slice(0, 5).map((p) => ({ path: `src/${p.id}.js`, code: p.example.code }));
    const copies = Array.from({ length: 4 }, (_, i) => ({ path: `src/copy${i}.js`, code: tally.replace(/tally/g, `tally${i}`).replace(/word/g, `w${i}`) }));
    const picked = await findLogic([...copies, ...files], 5);
    expect(new Set(picked.map((t) => t.patterns[0]!.id)).size).toBe(5);
  });

  it('takes a function that appears twice once', async () => {
    const picked = await findLogic([{ path: 'a.js', code: tally }, { path: 'b.js', code: tally }]);
    expect(picked).toHaveLength(1);
  });

  it('leaves out generated files and very long functions', async () => {
    const long = tally.replace('return counts;', `${'  words.push(1);\n'.repeat(90)}  return counts;`);
    expect(await findLogic([{ path: 'a.js', code: `// @generated\n${tally}` }, { path: 'b.js', code: long }])).toEqual([]);
  });

  it('gives lines as they are in the function, not in the file', async () => {
    const [target] = await findLogic([{ path: 'a.js', code: `const x = 1;\n\n${tally}` }]);
    expect(target).toMatchObject({ name: 'tally', start: 3, end: 9 });
    expect(target!.code.split('\n')[target!.patterns[0]!.lines[0]! - 1]).toContain('counts[word] =');
  });

  it.each([
    ['exports.countWords = function (words) {', 'countWords'],
    ['module.exports.countWords = async (words) => {', 'countWords'],
    ['Text.prototype.countWords = function (words) {', 'countWords'],
    // It has no name, and then the whole file is what there is to explain
    ['module.exports = (words) => {', ''],
  ])('finds “%s”', async (opening, name) => {
    const code = tally.replace('function tally(words) {', opening).replace(/\}\n$/, '};\n');
    const [target] = await findLogic([{ path: 'controllers/text.js', code: `const db = require('./db');\n\n${code}` }]);
    expect(target).toMatchObject({ name, patterns: [{ id: 'counting' }] });
    if (name) expect(target).toMatchObject({ start: 3, end: 9, code: code.trimEnd() });
  });

  it('moves code to the left', () => {
    expect(dedent('const f = () => {\n    if (a) {\n      b();\n    }\n  };')).toBe('const f = () => {\n  if (a) {\n    b();\n  }\n};');
  });
});

describe('taking a function out of its file', () => {
  const take = async (code: string, name: string) => {
    const target = { path: 'a.tsx', language: 'tsx' as const, name, owner: null, kind: 'function' as const, start: code.split('\n').findIndex((l) => l.includes(name)) + 1, end: 0, code: '', patterns: [] };
    return bundle(code, target);
  };

  it('brings along what it uses from the same file, and it runs', async () => {
    const taken = await take(
      "import { db } from './db';\nconst STEP = 2;\nconst unused = db;\nfunction double(n: number) {\n  return n * STEP;\n}\nexport const all = (list: number[]): number[] => {\n  return list.map(double);\n};",
      'all',
    );
    expect(taken!.code).not.toContain('unused');
    const { outcome } = await run(makeRunnable(taken!.code).probed, 'all([1, 2])');
    expect(outcome.text).toBe('[2, 4]');
  });

  it.each([
    ['a database', "import { db } from './db';\nexport async function load(id) {\n  return db.user.find(id);\n}"],
    ['the page', 'function load() {\n  return document.title;\n}'],
    ['the network', 'async function load(url) {\n  return fetch(url);\n}'],
    ['JSX', 'function load(a) {\n  return <b>{a}</b>;\n}'],
  ])('says no to one that needs %s', async (_, code) => expect(await take(code, 'load')).toBeNull());

  it('doesn’t mind types from elsewhere', async () => {
    expect(await take("import type { User } from './user';\nfunction names(users: User[]) {\n  return users.map((u) => u.name);\n}", 'names')).not.toBeNull();
  });
});
