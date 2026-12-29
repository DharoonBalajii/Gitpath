import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIError, generateJson } from '../ai';
import type { Outline } from '../lessons/schemas';
import type { LogicTarget } from '../logic/code/select';
import type { PatternId } from '../logic/patterns/catalogue';
import type { RepositoryGraph } from '../types/index';
import { checkOutline, planCourse, summarise, type OutlineInput, type PlannedCourse } from './outline';

vi.mock('../db/client', () => ({ db: {} }));
vi.mock('../logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../ai', async () => ({ ...(await import('../ai/types')), generateJson: vi.fn() }));
beforeEach(() => {
  vi.mocked(generateJson).mockReset();
});

const target = (name: string, path: string, pattern: PatternId = 'counting'): LogicTarget => ({
  path, name, owner: null, kind: 'function', language: 'typescript', start: 1, end: 5, code: `function ${name}() {}`,
  patterns: [{ id: pattern, lines: [1] }],
});
const file = (path: string, more: object = {}) => ({ path, lines: 10, sizeBytes: 100, complexity: 1, purpose: 'other', isConfig: false, isEntryPoint: false, ...more });

function inputWith(targets: LogicTarget[], files = ['lib/cart.ts', 'app/page.tsx']): OutlineInput {
  const graph = { files: files.map((path) => file(path)), importGraph: {}, apiRoutes: [], conceptTags: ['react'], dbSchema: null };
  return {
    project: { name: 'ana/shop', description: null, language: 'TypeScript' },
    graph: graph as unknown as RepositoryGraph,
    targets,
    files: new Set(files),
    userId: 'ana',
    shareable: true,
  };
}

const lesson = (more: Partial<Outline['modules'][number]['lessons'][number]>) => ({ title: 'A lesson', description: '', difficulty: 'BEGINNER', logic: '', files: [], concepts: [], ...more });
const outline = (...modules: Partial<Outline['modules'][number]>[]): Outline => ({
  title: 'The shop', description: '', difficulty: 'beginner', goals: ['Know the cart', ' '], tags: [],
  modules: modules.map((m) => ({ title: 'Chapter', description: '', lessons: [], ...m })),
});
const functionsIn = (course: PlannedCourse) => course.modules.flatMap((m) => m.lessons.flatMap((l) => l.logic?.name ?? []));

describe('a plan by AI', () => {
  const [add, total] = [target('add', 'lib/cart.ts'), target('total', 'lib/cart.ts')];

  it('is used for the order, titles and topics', () => {
    const course = checkOutline(
      outline({ lessons: [lesson({ title: 'Adding it up', logic: 'L2' }), lesson({ title: 'The page', files: ['app/page.tsx'], concepts: ['Server Components', 'x'] }), lesson({ logic: 'L1' })] }),
      inputWith([add, total]),
    );
    expect(course.modules[0]!.lessons).toMatchObject([
      { title: 'Adding it up', logic: total, files: ['lib/cart.ts'] },
      { title: 'The page', logic: null, files: ['app/page.tsx'], concepts: ['server-components'] },
      { logic: add },
    ]);
    expect(course).toMatchObject({ title: 'The shop', difficulty: 'BEGINNER', goals: ['Know the cart'] });
  });

  it('can’t bring in files that don’t exist, or a function twice', () => {
    const course = checkOutline(
      outline({ lessons: [lesson({ files: ['../../etc/passwd', '.env', 'lib/made-up.ts'] }), lesson({ logic: 'L1' }), lesson({ logic: 'L1' }), lesson({ logic: 'L9' })] }),
      inputWith([add]),
    );
    expect(course.modules.flatMap((m) => m.lessons)).toHaveLength(1);
    expect(functionsIn(course)).toEqual(['add']);
  });

  it('gets the functions it forgot, next to others from their folder', () => {
    const login = target('login', 'auth/login.ts');
    const course = checkOutline(outline({ title: 'Cart', lessons: [lesson({ logic: 'L1' })] }), inputWith([add, total, login]));
    expect(course.modules.map((m) => [m.title, m.lessons.map((l) => l.logic?.name)])).toEqual([
      ['Cart', ['add', 'total']],
      ['More logic from this project', ['login']],
    ]);
  });

  it('never loses a function, however long its chapters are', () => {
    const many = Array.from({ length: 12 }, (_, i) => target(`f${i + 1}`, 'lib/cart.ts'));
    const course = checkOutline(outline({ lessons: many.map((_, i) => lesson({ logic: `L${i + 1}` })) }), inputWith(many));
    expect(functionsIn(course).sort()).toEqual(many.map((t) => t.name).sort());
    expect(Math.max(...course.modules.map((m) => m.lessons.length))).toBeLessThanOrEqual(7);
  });
});

describe('without a plan by AI', () => {
  const targets = [target('add', 'lib/cart.ts'), target('walk', 'lib/tree.ts', 'tree-walk')];

  it.each(['off', 'budget', 'busy', 'failed'] as const)('makes one from the ideas in the code (%s)', async (problem) => {
    vi.mocked(generateJson).mockRejectedValue(new AIError(problem, 'No'));
    const course = await planCourse(inputWith(targets));
    expect(course.title).toBe('The logic of shop');
    expect(functionsIn(course).sort()).toEqual(['add', 'walk']);
    expect(course.modules).toHaveLength(2);
  });

  it('doesn’t sound as if something was wrong with code that deals with a risk', async () => {
    vi.mocked(generateJson).mockRejectedValue(new AIError('off', 'No'));
    const { modules } = await planCourse(inputWith([target('readNote', 'lib/notes.ts', 'owner-check'), target('pay', 'lib/pay.ts', 'transaction')]));
    expect(modules).toMatchObject([{ title: 'Ready for the real world', description: 'Functions in this project that deal with what breaks in real apps.' }]);
    expect(modules[0]!.lessons.map((l) => l.title)).toEqual(['“Is this yours?” in readNote', 'All or nothing in pay']);
  });

  it('does the same when nothing in the plan can be used', async () => {
    vi.mocked(generateJson).mockResolvedValue(outline({ lessons: [] }) as never);
    // The functions are added in any case, so there is something to learn
    expect(functionsIn(await planCourse(inputWith(targets))).sort()).toEqual(['add', 'walk']);
  });

  it('says so when there’s nothing to make one from', async () => {
    vi.mocked(generateJson).mockRejectedValue(new AIError('off', 'No'));
    await expect(planCourse(inputWith([]))).rejects.toMatchObject({ problem: 'off' });
  });
});

describe('what AI gets to see', () => {
  it('is names, and never the code', () => {
    const seen = summarise(inputWith([target('add', 'lib/cart.ts')]));
    expect(seen).toContain('L1: add in lib/cart.ts, 5 lines (counting)');
    expect(seen).toContain('app/page.tsx');
    expect(seen).not.toContain('function add');
  });
});
