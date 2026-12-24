import { describe, expect, it } from 'vitest';
import { PATTERNS, type PatternId } from '../patterns/catalogue';
import { detectPatterns } from './detect';
import { readFunctions } from './facts';
import { withTree, type CodeLanguage } from './parser';

async function detect(code: string, language: CodeLanguage) {
  return withTree(code, language, (root) =>
    readFunctions(root, language).map((facts) => ({ name: facts.name, kind: facts.kind, matches: detectPatterns(facts) })),
  );
}

describe('recognising ideas', () => {
  it.each(PATTERNS.map((p) => [p.id, p.example.code] as const))('%s, in its own example', async (id, code) => {
    const found = await detect(code, 'javascript');
    expect(found.map((f) => f.matches[0]?.pattern)).toContain(id);
  });

  const elsewhere: [CodeLanguage, PatternId, string][] = [
    ['python', 'counting', 'def tally(words):\n    counts = {}\n    for word in words:\n        counts[word] = counts.get(word, 0) + 1\n    return counts\n'],
    ['python', 'grouping', 'def by_city(people):\n    groups = {}\n    for person in people:\n        groups.setdefault(person["city"], []).append(person)\n    return groups\n'],
    ['python', 'seen-set', 'def unique(items):\n    seen = set()\n    out = []\n    for item in items:\n        if item in seen:\n            continue\n        seen.add(item)\n        out.append(item)\n    return out\n'],
    ['python', 'binary-search', 'def find(nums, target):\n    low, high = 0, len(nums) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n'],
    ['python', 'graph-search', 'def reach(graph, start):\n    seen = {start}\n    queue = [start]\n    while queue:\n        node = queue.pop(0)\n        for neighbor in graph[node]:\n            if neighbor not in seen:\n                seen.add(neighbor)\n                queue.append(neighbor)\n    return seen\n'],
    ['python', 'filter-and-map', 'def emails(users):\n    return [\n        user["email"].lower()\n        for user in users if user["active"]\n    ]\n'],
    ['python', 'custom-sort', 'def rank(players):\n    best = sorted(players, key=lambda p: (-p["score"], p["name"]))\n    return best\n'],
    ['python', 'memoization', 'def price(item, cache={}):\n    if item in cache:\n        return cache[item]\n    cache[item] = look_up(item)\n    return cache[item]\n'],
    ['python', 'object-with-state', 'class Basket:\n    def __init__(self):\n        self.items = []\n\n    def add(self, item):\n        self.items.append(item)\n\n    def total(self):\n        return sum(i.price for i in self.items)\n'],
    ['java', 'counting', 'class A {\n  Map<String, Integer> tally(List<String> words) {\n    Map<String, Integer> counts = new HashMap<>();\n    for (String word : words) {\n      counts.put(word, counts.getOrDefault(word, 0) + 1);\n    }\n    return counts;\n  }\n}\n'],
    ['java', 'seen-set', 'class A {\n  boolean repeats(int[] nums) {\n    Set<Integer> seen = new HashSet<>();\n    for (int n : nums) {\n      if (seen.contains(n)) return true;\n      seen.add(n);\n    }\n    return false;\n  }\n}\n'],
    ['java', 'two-pointers', 'class A {\n  boolean same(String s) {\n    int left = 0;\n    int right = s.length() - 1;\n    while (left < right) {\n      if (s.charAt(left) != s.charAt(right)) return false;\n      left++;\n      right--;\n    }\n    return true;\n  }\n}\n'],
    ['java', 'recursion', 'class A {\n  int factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n  }\n}\n'],
    ['go', 'counting', 'package main\n\nfunc tally(words []string) map[string]int {\n\tcounts := map[string]int{}\n\tfor _, w := range words {\n\t\tcounts[w]++\n\t}\n\treturn counts\n}\n'],
    ['go', 'grouping', 'package main\n\nfunc byCity(people []Person) map[string][]Person {\n\tgroups := map[string][]Person{}\n\tfor _, p := range people {\n\t\tgroups[p.City] = append(groups[p.City], p)\n\t}\n\treturn groups\n}\n'],
    ['go', 'running-total', 'package main\n\nfunc sum(nums []int) int {\n\ttotal := 0\n\tfor _, n := range nums {\n\t\ttotal += n\n\t}\n\treturn total\n}\n'],
    ['typescript', 'merging-records', 'export function save(rows: Row[], next: Row): Row[] {\n  return rows.map((row) => (row.id === next.id ? { ...row, ...next } : row));\n}\n'],
    ['typescript', 'ranges', 'export function lineRuns(lines: number[]) {\n  const runs: { from: number; to: number }[] = [];\n  for (const n of [...new Set(lines)].sort((a, b) => a - b)) {\n    const last = runs[runs.length - 1];\n    if (last && n === last.to + 1) last.to = n;\n    else runs.push({ from: n, to: n });\n  }\n  return runs;\n}\n'],
    ['python', 'ranges', 'def runs(pages):\n    out = []\n    for page in sorted(pages):\n        if out and page == out[-1][1] + 1:\n            out[-1][1] = page\n        else:\n            out.append([page, page])\n    return out\n'],
    ['tsx', 'debounce', 'export function Search() {\n  const timer = useRef<number>();\n  const onType = (text: string) => {\n    clearTimeout(timer.current);\n    timer.current = setTimeout(() => load(text), 300);\n  };\n  return <input onChange={(e) => onType(e.target.value)} />;\n}\n'],
  ];
  it.each(elsewhere)('in %s: %s', async (language, pattern, code) => {
    const found = await detect(code, language);
    expect(found.flatMap((f) => f.matches.map((m) => m.pattern))).toContain(pattern);
  });

  /** The ideas in some code, surest first */
  const ideasIn = async (code: string, language: CodeLanguage) => (await detect(code, language)).flatMap((f) => f.matches.map((m) => m.pattern));

  // Each of these was once taken for something it isn't, in a real project
  const NOT: [CodeLanguage, string, string, string][] = [
    ['python', 'queue', 'cutting off a first letter', 'def clean(text):\n    if text.startswith("."):\n        text = text[1:]\n    first = text[0]\n    return first + text\n'],
    ['go', 'events', 'listing the names of handlers', 'package main\n\nfunc names(handlers []Handler) []string {\n\tout := []string{}\n\tfor _, h := range handlers {\n\t\tout = append(out, nameOf(h))\n\t}\n\treturn out\n}\n'],
    ['python', 'events', 'asking handlers for their level', 'def has_level(logger, level):\n    return any(handler.level <= level for handler in logger.handlers)\n'],
    ['python', 'retry', 'a docstring that says “tries”', 'def find_app(module):\n    """This tries to find the app."""\n    for name in ("app", "main"):\n        try:\n            return load(module, name)\n        except KeyError:\n            continue\n'],
    ['javascript', 'recursion', 'another function with the same name', 'res.vary = function (field) {\n  vary(this, field);\n  return this;\n};\n'],
    ['typescript', 'recursion', 'a method that hands over to a function', 'class Users {\n  async load(id: string) {\n    const user = await load(id);\n    return user;\n  }\n}\n'],
    ['python', 'recursion', 'a method that hands over to a function', 'class Tree:\n    def height(self):\n        return height(self.root)\n'],
    ['java', 'recursion', 'an overload', 'class Log {\n  void write(String text) {\n    write(text, null);\n  }\n}\n'],
    ['python', 'grid-walk', 'a table inside a table', 'def find(spec, names, codes):\n    for code in codes:\n        for name in names:\n            handler = spec[name][code]\n            if handler:\n                return handler\n'],
    ['python', 'text-parsing', 'putting paths together', 'def read(root, name):\n    path = os.path.join(root, name)\n    base = os.path.split(path)\n    exec(compile(open(path).read(), path, "exec"))\n    return base\n'],
    ['typescript', 'text-parsing', 'going to another page', 'function leave(path: string) {\n  if (path.startsWith("/app")) {\n    router.replace("/login");\n    router.replace("/");\n  }\n}\n'],
    ['java', 'top-few', 'only making a heap', 'class A {\n  Queue<Object> read(List<Object> items) {\n    PriorityQueue<Object> queue = new PriorityQueue<>(items.size());\n    queue.addAll(items);\n    return queue;\n  }\n}\n'],
    ['java', 'custom-sort', 'sorting without a rule', 'class A {\n  int[] order(int[] items) {\n    int[] copy = items.clone();\n    Arrays.sort(copy);\n    return copy;\n  }\n}\n'],
    ['python', 'grouping', 'adding one callback', 'def before(self, f):\n    self.record(lambda s: s.funcs.setdefault(None, []).append(f))\n    return f\n'],
    ['javascript', 'remainders', 'asking whether a number is even', 'function median(sorted) {\n  const middle = Math.floor(sorted.length / 2);\n  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];\n}\n'],
    ['typescript', 'custom-sort', 'a query that the database sorts', 'async function recent(userId: string) {\n  return db.select().from(logs).where(eq(logs.userId, userId)).orderBy(desc(logs.at)).limit(10);\n}\n'],
    ['javascript', 'sliding-window', 'reading a run of the same kind', 'function runs(items) {\n  const all = [];\n  for (let i = 0; i < items.length; i += 1) {\n    const run = [];\n    while (i < items.length && isText(items[i])) {\n      run.push(items[i]);\n      i += 1;\n    }\n    all.push(run);\n  }\n  return all;\n}\n'],
    ['typescript', 'nested-loops', 'one step after the other', 'function texts(parts: Part[]) {\n  return parts.filter((p) => p.type === "text").map((p) => p.text).join("");\n}\n'],
    ['typescript', 'nested-loops', 'a “find” that takes nothing', 'function others(decorations: Decorations, id: string) {\n  return decorations.find().filter((d) => d.id !== id);\n}\n'],
    ['typescript', 'state-machine', 'picking an answer for a type', 'function statusOf(type: string) {\n  switch (type) {\n    case "missing": return 404;\n    case "forbidden": return 403;\n    default: return 500;\n  }\n}\n'],
    ['typescript', 'running-total', 'putting a text together', 'function join(parts: string[]) {\n  return parts.reduce((text, part) => text + part, "");\n}\n'],
    ['go', 'best-so-far', 'cutting something shorter', 'package main\n\nfunc walk(path string) string {\n\tfor {\n\t\ti := next(path)\n\t\tif i < len(path) {\n\t\t\tpath = path[i:]\n\t\t\tcontinue\n\t\t}\n\t\treturn path\n\t}\n}\n'],
  ];
  it.each(NOT)('in %s, doesn’t see %s in %s', async (language, pattern, _what, code) => {
    expect(await ideasIn(code, language)).not.toContain(pattern);
  });

  const ALSO: [CodeLanguage, string, string, string][] = [
    ['go', 'queue', 'a queue made by hand', 'package main\n\nfunc serve(waiting []Job) {\n\tfor len(waiting) > 0 {\n\t\tnext := waiting[0]\n\t\twaiting = waiting[1:]\n\t\trun(next)\n\t}\n}\n'],
    ['go', 'tree-walk', 'a method that calls itself', 'package main\n\nfunc (t *Tree) insert(node *Node, v int) *Node {\n\tif node == nil {\n\t\treturn &Node{v: v}\n\t}\n\tif v < node.v {\n\t\tnode.left = t.insert(node.left, v)\n\t} else {\n\t\tnode.right = t.insert(node.right, v)\n\t}\n\treturn node\n}\n'],
    ['javascript', 'recursion', 'a function on an object that calls itself', 'app.param = function param(name, fn) {\n  if (Array.isArray(name)) {\n    for (const one of name) this.param(one, fn);\n    return this;\n  }\n  this.router.param(name, fn);\n  return this;\n};\n'],
    ['python', 'chunking', 'a while loop, the way Black writes it', 'def slices(text, size):\n    pos = 0\n    while pos < len(text):\n        yield text[pos : pos + size]\n        pos += size\n'],
    ['python', 'seen-set', 'a list that is used as a set', 'def domains(cookies):\n    found = []\n    for cookie in cookies:\n        if cookie.domain not in found:\n            found.append(cookie.domain)\n    return found\n'],
    ['javascript', 'sliding-window', 'a window with both ends in the head of the loop', 'function longest(nums) {\n  let best = 0;\n  let zeros = 0;\n  for (let slow = 0, fast = 0; fast < nums.length; fast++) {\n    if (nums[fast] === 0) zeros++;\n    while (zeros > 1) {\n      if (nums[slow] === 0) zeros--;\n      slow++;\n    }\n    best = Math.max(best, fast - slow + 1);\n  }\n  return best;\n}\n'],
    ['typescript', 'nested-loops', 'a search for each item', 'function withNames(posts: Post[], users: User[]) {\n  return posts.map((post) => ({ ...post, author: users.find((user) => user.id === post.userId) }));\n}\n'],
    ['javascript', 'state-machine', 'a switch that says what comes next', 'function follow(events) {\n  let state = "draft";\n  for (const event of events) {\n    switch (state) {\n      case "draft": state = event === "submit" ? "review" : state; break;\n      case "review": state = event === "approve" ? "live" : "draft"; break;\n    }\n  }\n  return state;\n}\n'],
    ['javascript', 'events', 'calling each listener', 'function emit(listeners, data) {\n  for (const listener of listeners) {\n    listener(data);\n  }\n}\n'],
    ['typescript', 'events', 'telling each observer', 'function tell(observers: Observer[], change: Change) {\n  observers.forEach((observer) => {\n    observer.update(change);\n  });\n}\n'],
    ['javascript', 'remainders', 'taking off one digit at a time', 'function digits(n) {\n  const all = [];\n  while (n > 0) {\n    all.unshift(n % 10);\n    n = Math.floor(n / 10);\n  }\n  return all;\n}\n'],
    ['python', 'remainders', 'hours and minutes', 'def clock(minutes):\n    hours, rest = divmod(minutes, 60)\n    return f"{hours}:{rest:02}"\n'],
  ];
  it.each(ALSO)('in %s, sees %s in %s', async (language, pattern, _what, code) => {
    expect(await ideasIn(code, language)).toContain(pattern);
  });

  it('shows the line of the call in a chain, and not where the chain starts', async () => {
    const code = 'function names(users) {\n  return users\n    .filter((u) => u.isActive)\n    .sort((a, b) => a.age - b.age);\n}\n';
    const [found] = await detect(code, 'javascript');
    expect(found!.matches.find((m) => m.pattern === 'custom-sort')!.lines).toEqual([4]);
  });

  it('says which lines show it', async () => {
    const [found] = await detect('function tally(words) {\n  const counts = {};\n  for (const w of words) {\n    counts[w] = (counts[w] ?? 0) + 1;\n  }\n  return counts;\n}', 'javascript');
    expect(found!.matches[0]).toMatchObject({ pattern: 'counting', lines: [4] });
  });

  it('finds nothing in code that only passes things along', async () => {
    const found = await detect('export function save(user) {\n  return db.user.create({ data: user });\n}\nconst add = (a, b) => a + b;', 'typescript');
    expect(found.flatMap((f) => f.matches)).toEqual([]);
  });

  it('doesn’t take tidying up a timer for debouncing', async () => {
    const found = await detect('function useTick() {\n  useEffect(() => {\n    const t = setTimeout(tick, 10);\n    return () => clearTimeout(t);\n  }, []);\n}', 'typescript');
    expect(found.flatMap((f) => f.matches.map((m) => m.pattern))).not.toContain('debounce');
  });

  it('only takes an upsert for merging if it changes something', async () => {
    const upsert = (update: string) => detect(`async function save(user) {\n  await db.user.upsert({\n    where: { id: user.id },\n    update: ${update},\n    create: user,\n  });\n}`, 'typescript');
    expect((await upsert('{ name: user.name }')).flatMap((f) => f.matches.map((m) => m.pattern))).toContain('merging-records');
    expect((await upsert('{}')).flatMap((f) => f.matches.map((m) => m.pattern))).not.toContain('merging-records');
  });

  it('reads a file without functions as one script', async () => {
    const found = await detect('counts = {}\nfor word in words:\n    counts[word] = counts.get(word, 0) + 1\nprint(counts)\n', 'python');
    expect(found).toMatchObject([{ name: '', kind: 'script', matches: [{ pattern: 'counting' }] }]);
  });

  it('is quick with a long table', async () => {
    const rows = Array.from({ length: 150 }, (_, i) => `  row${i}: { title: "Row ${i}", tags: [] },`);
    const started = Date.now();
    await detect(`export const TABLE = {\n${rows.join('\n')}\n} satisfies Table;\nconst first = TABLE.row1;`, 'typescript');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('copes with code that has mistakes in it', async () => {
    await expect(detect('function broken( {\n  for (const x of ) {\n    total +=\n', 'javascript')).resolves.toBeDefined();
  });
});
