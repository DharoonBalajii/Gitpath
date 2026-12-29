/**
 * Plans a course: which lessons there are, in which order, and what each is about.
 *
 * The lessons about logic are chosen by reading the code (lib/logic/code). One AI request puts
 * them in order next to lessons about the project as a whole. Nothing is written yet: that
 * happens when someone opens a lesson, so nobody pays for lessons that nobody reads.
 */

import type { Difficulty } from '@prisma/client';
import { AIError, generateJson } from '../ai';
import { logger } from '../logger';
import { nameOf } from '../logic/code/name';
import type { LogicTarget } from '../logic/code/select';
import { FAMILIES, patternById } from '../logic/patterns/catalogue';
import { inText } from '../logic/patterns/names';
import { OUTLINE } from '../lessons/prompts';
import { outlineSchema, type Outline } from '../lessons/schemas';
import type { RepositoryGraph } from '../types/index';

export interface PlannedCourse {
  title: string;
  description: string;
  difficulty: Difficulty;
  goals: string[];
  tags: string[];
  modules: PlannedModule[];
}

export interface PlannedModule {
  title: string;
  description: string;
  lessons: PlannedLesson[];
}

export interface PlannedLesson {
  title: string;
  description: string;
  difficulty: Difficulty;
  minutes: number;
  concepts: string[];
  /** The function it explains, or null if it's about how files work together */
  logic: LogicTarget | null;
  files: string[];
}

export interface OutlineInput {
  project: { name: string; description: string | null; language: string | null };
  graph: RepositoryGraph;
  targets: LogicTarget[];
  /** Files whose text can be shown in a lesson */
  files: ReadonlySet<string>;
  userId: string | null;
  shareable: boolean;
}

const MAX_MODULES = 7;
const MAX_LESSONS_IN_MODULE = 7;
const MAX_FILE_LESSONS = 10;
const LOGIC_MINUTES = 8;
const FILES_MINUTES = 12;

/** Plans a course with AI, or with what the code shows if AI isn't available. */
export async function planCourse(input: OutlineInput): Promise<PlannedCourse> {
  try {
    const outline = await generateJson({
      task: 'outline',
      userId: input.userId,
      shareable: input.shareable,
      instructions: OUTLINE,
      input: summarise(input),
      schema: outlineSchema,
    });
    const course = checkOutline(outline, input);
    if (course.modules.length) return course;
    logger.warn('[course] The outline had no lessons that can be used', { project: input.project.name });
  } catch (error) {
    if (!(error instanceof AIError)) throw error;
    logger.warn('[course] Planning without AI', { project: input.project.name, reason: error.problem });
    // It's about the code either way, but without AI there's nobody to explain how files work together
    if (!input.targets.length) throw error;
  }
  return planWithoutAI(input);
}

/** Drops what doesn't exist, limits the rest, and adds functions that were left out. */
export function checkOutline(outline: Outline, { targets, files, project }: OutlineInput): PlannedCourse {
  const left = new Map(targets.map((target, i) => [i + 1, target]));
  let fileLessons = 0;

  const modules = outline.modules.slice(0, MAX_MODULES).map((module): PlannedModule => {
    const lessons: PlannedLesson[] = [];
    for (const lesson of module.lessons) {
      // Before a function counts as used, or it would be missing from the course
      if (lessons.length === MAX_LESSONS_IN_MODULE) break;
      const number = Number(/\d+/.exec(lesson.logic)?.[0]);
      const target = left.get(number) ?? null;
      const known = [...new Set(lesson.files)].filter((file) => files.has(file)).slice(0, 4);
      if (target) left.delete(number);
      // About a function that was already used, or about files that aren't there
      else if (!known.length || fileLessons++ >= MAX_FILE_LESSONS) continue;
      lessons.push({
        title: lesson.title.trim() || (target ? titleOf(target) : 'How it fits together'),
        description: lesson.description.trim(),
        difficulty: readDifficulty(lesson.difficulty),
        minutes: target ? LOGIC_MINUTES : FILES_MINUTES,
        concepts: target ? [] : readConcepts(lesson.concepts),
        logic: target,
        files: target ? [target.path] : known,
      });
    }
    return { title: module.title.trim(), description: module.description.trim(), lessons };
  });

  // Each one was picked for a reason, so a function that the outline forgot still gets its lesson
  for (const target of left.values()) {
    const home = modules.find((m) => m.lessons.length < MAX_LESSONS_IN_MODULE && m.lessons.some((l) => l.files.some((f) => folderOf(f) === folderOf(target.path))));
    const lesson = logicLesson(target);
    if (home) home.lessons.push(lesson);
    else {
      const last = modules.at(-1);
      if (last?.title === MORE.title && last.lessons.length < MAX_LESSONS_IN_MODULE) last.lessons.push(lesson);
      else modules.push({ ...MORE, lessons: [lesson] });
    }
  }

  return {
    title: outline.title.trim() || `How ${project.name} works`,
    description: outline.description.trim(),
    difficulty: readDifficulty(outline.difficulty),
    goals: outline.goals.map((g) => g.trim()).filter(Boolean).slice(0, 5),
    tags: outline.tags.map((t) => t.trim()).filter(Boolean).slice(0, 6),
    modules: modules.filter((m) => m.lessons.length > 0),
  };
}

const MORE = { title: 'More logic from this project', description: 'Functions that are worth a closer look.' };

/** One module for each family of ideas that was found. */
export function planWithoutAI({ targets, project, graph }: OutlineInput): PlannedCourse {
  const modules = FAMILIES.map(({ id, name, chapter }) => ({
    ...(chapter ?? { title: name, description: `Functions in this project that belong to “${name.toLowerCase()}”.` }),
    lessons: targets.filter((t) => patternById(t.patterns[0]!.id).family === id).map(logicLesson),
  })).filter((module) => module.lessons.length > 0);
  return {
    title: `The logic of ${project.name.split('/').at(-1)}`,
    description: `The functions in ${project.name} that do the thinking, and the ideas they are built on.`,
    difficulty: 'BEGINNER',
    goals: [],
    tags: graph.conceptTags.slice(0, 5),
    modules,
  };
}

/** A lesson about one function, with what is known about it without AI */
export function logicLesson(target: LogicTarget): PlannedLesson {
  const [main] = target.patterns;
  return {
    title: titleOf(target),
    description: main ? `\`${nameOf(target) || target.path}\` ${patternById(main.id).does}.` : '',
    difficulty: 'INTERMEDIATE',
    minutes: LOGIC_MINUTES,
    concepts: [],
    logic: target,
    files: [target.path],
  };
}

function titleOf(target: LogicTarget): string {
  const [main] = target.patterns;
  const own = nameOf(target);
  if (!main) return own ? `What ${own} does` : 'What this code does';
  const { name } = patternById(main.id);
  return own ? `${inText(name)} in ${own}` : name;
}

/* ── What the AI gets to see ───────────────────────────────────────── */

const MAX_FILES_SHOWN = 45;

export function summarise({ project, graph, targets, files }: OutlineInput): string {
  const usedBy = countImports(graph);
  const importance = (file: RepositoryGraph['files'][number]) =>
    file.complexity + Math.min(5, usedBy.get(file.path) ?? 0) + (file.isEntryPoint ? 3 : 0) + (file.purpose === 'api-route' || file.purpose === 'page' ? 2 : 0);
  const shown = graph.files
    .filter((file) => files.has(file.path) && file.purpose !== 'test' && !file.isConfig)
    .map((file) => ({ file, worth: importance(file) }))
    .sort((a, b) => b.worth - a.worth)
    .slice(0, MAX_FILES_SHOWN);

  const section = (title: string, lines: string[]) => (lines.length ? `${title}\n${lines.join('\n')}` : '');
  return [
    `Project: ${project.name}\nDescription: ${project.description || 'none'}\nMain language: ${project.language || 'unknown'}\nUses: ${graph.conceptTags.join(', ') || 'unknown'}`,
    section(
      'Files (most important first)',
      shown.map(({ file }) => `${file.path} (${file.purpose}, ${file.lines} lines${usedBy.get(file.path) ? `, used by ${usedBy.get(file.path)}` : ''})`),
    ),
    section('API routes', graph.apiRoutes.slice(0, 20).map((r) => `${r.methods.join('/')} ${r.path} in ${r.filePath}`)),
    section('Database tables', (graph.dbSchema?.tables ?? []).slice(0, 20).map((t) => t.name)),
    section(
      'Functions',
      targets.map((t, i) => {
        const ideas = t.patterns.map((p) => patternById(p.id).name.toLowerCase()).join(', ');
        return `L${i + 1}: ${[t.owner, t.name].filter(Boolean).join('.') || 'a script'} in ${t.path}, ${t.end - t.start + 1} lines (${ideas})`;
      }),
    ),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** How many files import each file. Imports are written in several ways, so this goes by the end of the path. */
function countImports(graph: RepositoryGraph): Map<string, number> {
  const byEnding = new Map<string, string>();
  for (const { path } of graph.files) {
    const bare = path.replace(/\.\w+$/, '').replace(/\/index$/, '');
    byEnding.set(bare.split('/').slice(-2).join('/'), path);
  }
  const counts = new Map<string, number>();
  for (const imports of Object.values(graph.importGraph)) {
    for (const name of imports) {
      const path = byEnding.get(name.replace(/\.\w+$/, '').split('/').filter((part) => !/^[.@~]*$/.test(part)).slice(-2).join('/'));
      if (path) counts.set(path, (counts.get(path) ?? 0) + 1);
    }
  }
  return counts;
}

/* ── Reading what came back ────────────────────────────────────────── */

export function readDifficulty(text: string): Difficulty {
  const word = text.trim().toUpperCase();
  return word === 'BEGINNER' || word === 'ADVANCED' ? word : 'INTERMEDIATE';
}

/** Topics as they are stored: "Session cookies" becomes "session-cookies" */
export function readConcepts(names: string[]): string[] {
  const slugs = names.map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  return [...new Set(slugs)].filter((slug) => slug.length > 1 && slug.length < 50).slice(0, 4);
}

function folderOf(path: string): string {
  return path.split('/').slice(0, -1).join('/');
}
