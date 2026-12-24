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
    ['python', 'batch-loading', 'def with_authors(posts):\n    ids = {post.author_id for post in posts}\n    authors = {user.id: user for user in User.objects.filter(id__in=ids)}\n    return [(post, authors[post.author_id]) for post in posts]\n'],
    ['java', 'batch-loading', 'class A {\n  List<Order> load(List<Long> ids) {\n    return orders.findAllById(ids);\n  }\n}\n'],
    ['go', 'batch-loading', 'package main\n\nfunc files(db *sql.DB, entryIDs []int64) (*sql.Rows, error) {\n\tquery := `SELECT id, url FROM files WHERE entry_id = ANY($1)`\n\treturn db.Query(query, pq.Array(entryIDs))\n}\n'],
    ['python', 'error-handling', 'def settings(path):\n    try:\n        return json.loads(read(path))\n    except FileNotFoundError:\n        return {}\n'],
    ['java', 'error-handling', 'class A {\n  int port(String text) {\n    try {\n      return Integer.parseInt(text);\n    } catch (NumberFormatException e) {\n      return 8080;\n    }\n  }\n}\n'],
    ['go', 'error-handling', 'package main\n\nfunc find(id int) (*User, error) {\n\tuser, err := load(id)\n\tif errors.Is(err, sql.ErrNoRows) {\n\t\treturn nil, nil\n\t}\n\treturn user, err\n}\n'],
    ['python', 'race-condition', 'def ping(code):\n    with transaction.atomic():\n        check = Check.objects.select_for_update().get(code=code)\n        check.pings += 1\n        check.save()\n'],
    ['java', 'race-condition', 'class A {\n  void add(int n) {\n    synchronized (this) {\n      total += n;\n    }\n  }\n}\n'],
    ['go', 'race-condition', 'package main\n\nfunc (c *Cache) Set(key string, value int) {\n\tc.mu.Lock()\n\tdefer c.mu.Unlock()\n\tc.items[key] = value\n}\n'],
    ['tsx', 'race-condition', 'export function Profile({ id }: { id: string }) {\n  const [user, setUser] = useState<User>();\n  useEffect(() => {\n    let isOld = false;\n    load(id).then((found) => {\n      if (!isOld) setUser(found);\n    });\n    return () => {\n      isOld = true;\n    };\n  }, [id]);\n  return <Card user={user} />;\n}\n'],
    ['python', 'owner-check', 'def remove(request, code):\n    project = get_object_or_404(Project, code=code, owner=request.user)\n    project.delete()\n'],
    ['java', 'owner-check', 'class A {\n  void delete(Article article, User user) {\n    if (!article.getUserId().equals(user.getId())) {\n      throw new NotAllowed();\n    }\n    articles.remove(article);\n  }\n}\n'],
    ['go', 'owner-check', 'package main\n\nfunc remove(ctx context.Context, memo *Memo, user *User) error {\n\tif memo.CreatorID != user.ID {\n\t\treturn errDenied\n\t}\n\treturn store.Delete(ctx, memo.ID)\n}\n'],
    ['python', 'missing-values', 'def reset(email):\n    user = User.objects.filter(email=email).first()\n    if user is None:\n        return "sent"\n    send_link(user)\n    return "sent"\n'],
    ['java', 'missing-values', 'class A {\n  String nameOf(Long id) {\n    User user = users.selectByPrimaryKey(id);\n    if (user == null) {\n      return "Somebody";\n    }\n    return user.getName();\n  }\n}\n'],
    ['go', 'missing-values', 'package main\n\nfunc nameOf(id int) string {\n\tuser, ok := users[id]\n\tif !ok {\n\t\treturn "Somebody"\n\t}\n\treturn user.Name\n}\n'],
    ['python', 'transaction', 'def pay(sender, receiver, amount):\n    with transaction.atomic():\n        sender.balance -= amount\n        sender.save()\n        receiver.balance += amount\n        receiver.save()\n'],
    ['java', 'transaction', 'class A {\n  @Transactional\n  public void order(Order order) {\n    orders.save(order);\n    stock.decreaseBy(order.getAmount());\n  }\n}\n'],
    ['go', 'transaction', 'package main\n\nfunc create(db *sql.DB, user User) error {\n\ttx, err := db.Begin()\n\tif err != nil {\n\t\treturn err\n\t}\n\tdefer tx.Rollback()\n\tif _, err := tx.Exec(`INSERT INTO users (name) VALUES ($1)`, user.Name); err != nil {\n\t\treturn err\n\t}\n\tif _, err := tx.Exec(`INSERT INTO settings (name) VALUES ($1)`, user.Name); err != nil {\n\t\treturn err\n\t}\n\treturn tx.Commit()\n}\n'],
    ['python', 'idempotency', 'def send_invoice(invoice):\n    if invoice.sent_at:\n        return\n    deliver(invoice)\n    invoice.sent_at = timezone.now()\n    invoice.save()\n'],
    ['go', 'idempotency', 'package main\n\nfunc star(db *sql.DB, userID, postID int64) error {\n\t_, err := db.Exec(`INSERT INTO stars (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, postID)\n\treturn err\n}\n'],
    ['python', 'pagination', 'def items(session, page, size):\n    query = select(Item).order_by(Item.id)\n    return session.exec(query.offset((page - 1) * size).limit(size)).all()\n'],
    ['java', 'pagination', 'class A {\n  List<Product> list(int page, int size) {\n    PageHelper.startPage(page, size);\n    return products.selectAll();\n  }\n}\n'],
    ['go', 'pagination', 'package main\n\nfunc list(db *sql.DB, limit, offset int) (*sql.Rows, error) {\n\treturn db.Query(`SELECT id, title FROM posts ORDER BY id LIMIT $1 OFFSET $2`, limit, offset)\n}\n'],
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
    ['typescript', 'batch-loading', 'asking once for each item', 'async function authors(posts: Post[]) {\n  const names = [];\n  for (const post of posts) {\n    const user = await db.user.findUnique({ where: { id: post.userId } });\n    names.push(user?.name);\n  }\n  return names;\n}\n'],
    ['typescript', 'batch-loading', 'picking by a few kinds', 'async function open(teamId: string) {\n  return db.invoice.findMany({ where: { teamId, status: { in: ["SENT", "LATE"] } } });\n}\n'],
    ['python', 'batch-loading', 'one thing and what belongs to it', 'def details(code):\n    check = Check.objects.select_related("project").get(code=code)\n    return check.project.name\n'],
    ['typescript', 'error-handling', 'swallowing an error', 'async function warmUp() {\n  try {\n    await load();\n  } catch {}\n}\n'],
    ['typescript', 'error-handling', 'only writing an error down', 'async function track(event: string) {\n  try {\n    await send(event);\n  } catch (error) {\n    console.error(error);\n  }\n}\n'],
    ['typescript', 'error-handling', 'passing on the same error', 'async function save(user: User) {\n  try {\n    await db.user.create({ data: user });\n  } catch (error) {\n    throw error;\n  }\n}\n'],
    ['go', 'error-handling', 'what every Go function does', 'package main\n\nfunc title(id int) (string, error) {\n\tpost, err := load(id)\n\tif err != nil {\n\t\treturn "", err\n\t}\n\treturn post.Title, nil\n}\n'],
    ['typescript', 'race-condition', 'a counter in a loop', 'async function firstOf(urls: string[]) {\n  let i = 0;\n  for (const url of urls) {\n    i++;\n    const page = await fetch(url);\n    if (i === 1) return page;\n  }\n}\n'],
    ['typescript', 'race-condition', 'a time limit', 'async function load(url: string) {\n  const controller = new AbortController();\n  const timer = setTimeout(() => controller.abort(), 5000);\n  const response = await fetch(url, { signal: controller.signal });\n  clearTimeout(timer);\n  return response.json();\n}\n'],
    ['go', 'race-condition', 'a limit on how many run at once', 'package main\n\nfunc run(ctx context.Context, seats *semaphore.Weighted) error {\n\tif err := seats.Acquire(ctx, 1); err != nil {\n\t\treturn err\n\t}\n\tdefer seats.Release(1)\n\treturn work(ctx)\n}\n'],
    ['typescript', 'owner-check', 'looking up whoever is signed in', 'async function profile(userId: string) {\n  return db.user.findUnique({ where: { id: userId } });\n}\n'],
    ['typescript', 'owner-check', 'a list of their own things', 'async function recent(user: User) {\n  return db.select().from(logs).where(eq(logs.userId, user.id)).limit(10);\n}\n'],
    ['typescript', 'owner-check', 'writing down who made it', 'async function create(title: string, id: string) {\n  return db.post.create({ data: { title, author: { connect: { id } } } });\n}\n'],
    ['javascript', 'owner-check', 'taking back all of one kind', 'async function signOut(user) {\n  await Token.deleteMany({ user, type: "refresh" });\n}\n'],
    ['typescript', 'owner-check', 'keeping people from removing themselves', 'async function removeMember(userId: string, me: User) {\n  if (userId === me.id) return "You can’t remove yourself";\n  await db.member.delete({ where: { id: userId } });\n}\n'],
    ['javascript', 'missing-values', 'checking what somebody filled in', 'function rename(title) {\n  if (!title) throw new Error("A title, please");\n  save(title);\n}\n'],
    ['javascript', 'missing-values', 'doing something if there is more', 'function log(text, ...args) {\n  if (args.length) text += args.join(" ");\n  console.log(text);\n}\n'],
    ['javascript', 'missing-values', 'one setting that may be left out', 'function connect(options) {\n  const port = options.port ?? 5432;\n  return open(options.host, port);\n}\n'],
    ['typescript', 'transaction', 'only reading', 'async function page(skip: number) {\n  return db.$transaction([db.post.findMany({ skip, take: 20 }), db.post.count()]);\n}\n'],
    ['java', 'transaction', 'only reading', 'class A {\n  @Transactional(readOnly = true)\n  public Page load(Long id) {\n    return new Page(posts.findById(id), comments.findByPostId(id));\n  }\n}\n'],
    ['go', 'transaction', 'only reading', 'package main\n\nfunc stats(db *sql.DB) error {\n\ttx, err := db.Begin()\n\tif err != nil {\n\t\treturn err\n\t}\n\ttx.QueryRow(`SELECT count(*) FROM users`)\n\ttx.QueryRow(`SELECT count(*) FROM posts`)\n\treturn tx.Commit()\n}\n'],
    ['python', 'transaction', 'a single change', 'def rename(project, name):\n    with transaction.atomic():\n        project.name = name\n        project.save()\n'],
    ['typescript', 'idempotency', 'a name that is taken', 'async function signUp(email: string) {\n  const existing = await db.user.findUnique({ where: { email } });\n  if (existing) throw new Error("That email is taken");\n  return db.user.create({ data: { email } });\n}\n'],
    ['python', 'idempotency', 'making it if it isn’t there', 'def tokens_left(user):\n    bucket, created = Bucket.objects.get_or_create(user=user)\n    return bucket.left\n'],
    ['typescript', 'pagination', 'only the first few', 'async function newest() {\n  return db.post.findMany({ orderBy: { createdAt: "desc" }, take: 10 });\n}\n'],
    ['javascript', 'pagination', 'a piece of a text', 'function quote(text, start, end) {\n  const piece = text.slice(start, end);\n  return "“" + piece + "”";\n}\n'],
    ['go', 'race-condition', 'a text that says “synchronized”', 'package main\n\nfunc title(p Payload) string {\n\ttext := "Pull request synchronized: " + p.Title\n\treturn text\n}\n'],
    ['typescript', 'idempotency', 'a cache', 'function colors(code: string) {\n  const cached = tokensCache.get(code);\n  if (cached) {\n    return cached;\n  }\n  const tokens = paint(code);\n  tokensCache.set(code, tokens);\n  listeners.add(code);\n  return tokens;\n}\n'],
    ['typescript', 'idempotency', 'a shape that is on the page already', 'function shapeOf(group: Group, id: string) {\n  const existing = group.findOne("#" + id);\n  if (existing) {\n    return existing;\n  }\n  const shape = new Shape({ id });\n  group.add(shape);\n  return shape;\n}\n'],
    ['typescript', 'idempotency', 'the type of a message', 'function next(meta: Meta, state: State) {\n  if (meta.type === "clear") {\n    return null;\n  }\n  return state.setMeta(KEY, { type: "clear" });\n}\n'],
    ['typescript', 'owner-check', 'a request that the browser sends', 'async function remove(token: Token, team: Team) {\n  await deleteTokenMutation({ id: token.id, teamId: team.id });\n  toast("Token deleted");\n}\n'],
    ['python', 'batch-loading', 'a list that never changes', 'def open_tokens(user):\n    return Token.objects.filter(user=user, code__in=OPEN_CODES)\n'],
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
    ['typescript', 'batch-loading', 'what belongs to each item, in the same query', 'async function posts() {\n  return db.post.findMany({\n    orderBy: { createdAt: "desc" },\n    include: { author: true },\n  });\n}\n'],
    ['typescript', 'error-handling', 'a server that says no', 'async function load(url: string) {\n  const response = await fetch(url);\n  if (!response.ok) {\n    throw new Error("No luck: " + response.status);\n  }\n  return response.json();\n}\n'],
    ['typescript', 'error-handling', 'an error for the person to see', 'async function save(form: FormData) {\n  try {\n    await send(form);\n  } catch (error) {\n    setError("That didn’t work. Your text is still here.");\n  } finally {\n    setSaving(false);\n  }\n}\n'],
    ['typescript', 'race-condition', 'calling off the search before', 'let controller: AbortController | undefined;\n\nexport async function search(text: string) {\n  controller?.abort();\n  controller = new AbortController();\n  const response = await fetch("/search?q=" + text, { signal: controller.signal });\n  return response.json();\n}\n'],
    ['typescript', 'race-condition', 'a number that the database counts up', 'async function like(id: string) {\n  await db.post.update({ where: { id }, data: { likes: { increment: 1 } } });\n}\n'],
    ['typescript', 'owner-check', 'the owner in the query', 'async function remove(id: string, user: User) {\n  return db.note.deleteMany({ where: { id, userId: user.id } });\n}\n'],
    ['typescript', 'owner-check', 'the owner in the query of Supabase', 'async function read(id: string, user: User) {\n  return supabase.from("notes").select("*").eq("id", id).eq("user_id", user.id).single();\n}\n'],
    ['python', 'owner-check', 'the owner in SQL', 'def remove(cursor, note_id, user_id):\n    cursor.execute("DELETE FROM notes WHERE id = %s AND user_id = %s", (note_id, user_id))\n'],
    ['typescript', 'missing-values', 'an empty list', 'function average(numbers: number[]) {\n  if (numbers.length === 0) return null;\n  return total(numbers) / numbers.length;\n}\n'],
    ['typescript', 'missing-values', 'something that may not be there on the way', 'function lastOrder(user?: User) {\n  const order = user?.orders?.at(-1);\n  if (!order) return "Nothing yet";\n  return order.title;\n}\n'],
    ['typescript', 'transaction', 'a list of changes', 'async function accept(invite: Invite, userId: string) {\n  await db.$transaction([\n    db.member.create({ data: { teamId: invite.teamId, userId } }),\n    db.invite.delete({ where: { id: invite.id } }),\n  ]);\n}\n'],
    ['typescript', 'idempotency', 'a message that comes in again', 'async function onPayment(event: Stripe.Event) {\n  const known = await db.event.findUnique({ where: { eventId: event.id } });\n  if (known) return;\n  await db.event.create({ data: { eventId: event.id } });\n  await giveAccess(event);\n}\n'],
    ['typescript', 'idempotency', 'a button that is pressed twice', 'async function submit() {\n  if (isSending) return;\n  setIsSending(true);\n  await send(form);\n  setIsSending(false);\n}\n'],
    ['typescript', 'pagination', 'a cursor', 'async function messages(cursor?: string) {\n  const rows = await db.message.findMany({ take: 21, cursor: cursor ? { id: cursor } : undefined });\n  const nextCursor = rows.length > 20 ? rows.pop()!.id : null;\n  return { rows, nextCursor };\n}\n'],
  ];
  it.each(ALSO)('in %s, sees %s in %s', async (language, pattern, _what, code) => {
    expect(await ideasIn(code, language)).toContain(pattern);
  });

  it('says nothing about what code leaves out, because it can’t know whether it should be there', async () => {
    const risky = 'async function read(id: string) {\n  const note = await db.note.findUnique({ where: { id } });\n  for (const tag of note.tags) {\n    try {\n      await db.tag.update({ where: { id: tag }, data: { uses: tag.uses + 1 } });\n    } catch {}\n  }\n  return note.text;\n}\n';
    const risks = PATTERNS.filter((p) => p.family === 'apps').map((p) => p.id);
    expect((await ideasIn(risky, 'typescript')).filter((id) => risks.includes(id))).toEqual([]);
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
