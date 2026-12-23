import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../patterns/catalogue';
import { guessLanguage, readPasted, takeOutCode } from './pasted';

const CODE = {
  javascript: 'const total = (items) => items.reduce((sum, i) => sum + i.price, 0);',
  typescript: 'function total(items: Item[]): number {\n  let sum = 0;\n  for (const i of items) sum += i.price;\n  return sum;\n}',
  tsx: 'export function Total({ items }: { items: Item[] }) {\n  return <p>{items.length} things</p>;\n}',
  python: 'def total(items):\n    result = 0\n    for item in items:\n        result += item["price"]\n    return result',
  java: 'class Cart {\n  public int total(List<Item> items) {\n    int sum = 0;\n    for (Item i : items) sum += i.price;\n    return sum;\n  }\n}',
  go: 'package cart\n\nfunc Total(items []Item) int {\n\tsum := 0\n\tfor _, i := range items {\n\t\tsum += i.Price\n\t}\n\treturn sum\n}',
};

describe('which language it is', () => {
  it.each(Object.entries(CODE))('recognises %s', async (language, code) => expect(await guessLanguage(code)).toBe(language));

  it('recognises code without anything around it', async () => {
    expect(await guessLanguage('public int add(int a, int b) {\n  return a + b;\n}')).toBe('java');
    expect(await guessLanguage('func add(a int, b int) int {\n\treturn a + b\n}')).toBe('go');
    expect(await guessLanguage('for i in range(3):\n    print(i)')).toBe('python');
  });

  it('recognises a few lines from the middle of something', async () => {
    expect(await guessLanguage('const a = 1')).toBe('javascript');
    expect(await guessLanguage('items.map(x => x * 2)')).toBe('javascript');
    expect(await guessLanguage('for (const day of days) {\n    count[day]++;\n  }\n  return count;\n}')).toBe('javascript');
    expect(await guessLanguage('counts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1')).toBe('python');
  });

  it.each([
    'Please write me a poem about the sea. It should rhyme, and be short!',
    'hello there, this is no code at all, is it?',
    'Dear Sir or Madam, I am writing to you about the job. Kind regards, Ana',
    'my password is hunter2',
    'todo list',
    'https://example.com/a/page',
    '<html><body><h1>Hi</h1></body></html> and more text here.',
    '<ul><li>One</li><li>Two</li></ul>',
    '{"name": "shop", "version": 1, "tags": ["a", "b"]}',
    'name: shop\nversion: 1\nitems:\n  - a\n  - b',
    'body { color: red; margin: 0; }',
    '# Title\n\nSome *text* here.\n\n- one\n- two',
    'SELECT * FROM users WHERE id = 1',
    '',
    '   \n ',
  ])('turns down “%s”', async (text) => expect((await readPasted(text, null)).ok).toBe(false));

  it('turns down the wrong language, instead of explaining nonsense', async () => {
    expect(await readPasted(CODE.python, 'java')).toEqual({ ok: false, reason: 'unreadable' });
    expect(await readPasted('hello there, this is no code', 'python')).toEqual({ ok: false, reason: 'unreadable' });
    expect(await readPasted(CODE.go, 'go')).toMatchObject({ ok: true, language: 'go' });
  });
});

describe('the answer of an AI', () => {
  const fence = '```';

  it('has the code taken out of it', () => {
    expect(takeOutCode(`Sure! Here it is:\n\n${fence}js\n${CODE.javascript}\n${fence}\n\nLet me know if you want tests.`)).toBe(`${CODE.javascript}\n`);
  });

  it('is about the longest piece if there are more', () => {
    const answer = `Install it:\n${fence}bash\nnpm i\n${fence}\nThen:\n${fence}python\n${CODE.python}\n${fence}`;
    expect(takeOutCode(answer)).toBe(`${CODE.python}\n`);
  });

  it('stays as it is without them', () => {
    const code = 'const text = `a ``` b`;';
    expect(takeOutCode(code)).toBe(code);
    expect(takeOutCode(`${fence}js\nconst cut = "off";`)).toBe(`${fence}js\nconst cut = "off";`);
  });
});

describe('what to explain', () => {
  const names = async (code: string) => {
    const pasted = await readPasted(code, null);
    return pasted.ok ? pasted.targets.map((t) => t.name) : pasted.reason;
  };

  it('is the function, however short', async () => {
    const pasted = await readPasted(CODE.javascript, null);
    expect(pasted).toMatchObject({ ok: true, targets: [{ name: 'total', patterns: [{ id: 'running-total' }] }] });
  });

  it('is something even if no idea is recognised', async () => {
    const pasted = await readPasted('function greet(name) {\n  return "Hi " + name;\n}', null);
    expect(pasted).toMatchObject({ ok: true, targets: [{ name: 'greet', patterns: [] }] });
  });

  it('is a method that was copied without its class', async () => {
    const method = '  private async findUser(id: string): Promise<User | null> {\n    for (const user of this.users) {\n      if (user.id === id) return user;\n    }\n    return null;\n  }';
    const pasted = await readPasted(method, null);
    expect(pasted).toMatchObject({ ok: true, language: 'typescript', targets: [{ name: 'findUser', owner: null, start: 1, end: 6, patterns: [{ id: 'early-exit' }] }] });
    expect(pasted.ok && pasted.targets[0]!.code).toMatch(/^private async findUser.*\n  for \(/);
    expect(await names('add(item) {\n    this.items.push(item);\n  }\n\n  remove(id) {\n    delete this.byId[id];\n  }')).toEqual(['add', 'remove']);
  });

  it('doesn’t take a condition or a call for a method', async () => {
    expect(await names('if (user) {\n  count++;\n}')).toEqual(['']);
    expect(await names('describe("cart", () => {\n  run();\n});')).toEqual(['']);
  });

  it('is a script as a whole', async () => {
    const pasted = await readPasted('let sum = 0;\nfor (const n of [1, 2]) {\n  sum += n;\n}\nconsole.log(sum);', null);
    expect(pasted).toMatchObject({ ok: true, targets: [{ kind: 'script', start: 1, end: 5 }] });
  });

  it('is every function, in the order they are in, up to four', async () => {
    const functions = PATTERNS.slice(0, 6).map((p) => p.example.code.split('\n\n')[0]!);
    const pasted = await readPasted(functions.join('\n\n'), 'javascript');
    if (!pasted.ok) throw new Error(pasted.reason);
    expect(pasted.targets).toHaveLength(4);
    expect(pasted.targets.map((t) => t.start)).toEqual([...pasted.targets.map((t) => t.start)].sort((a, b) => a - b));
  });

  it('is what a component does before the component itself', async () => {
    const save = 'const save = (items) => {\n    const byId = {};\n    for (const i of items) byId[i.id] = i;\n    return byId;\n  };';
    expect(await names(`function List() {\n  ${save}\n  return <ul onClick={save} />;\n}`)).toEqual(['save']);
    expect(await names('function List() {\n  return <ul />;\n}')).toEqual(['List']);
  });

  it('isn’t something too long for one lesson', async () => {
    expect(await names(`function long() {\n${'  step();\n'.repeat(130)}}`)).toBe('too-long');
  });
});
