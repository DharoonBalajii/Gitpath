// What the tutor knows before the first question: the project, the lesson that's open, and
// which LeetCode problems go with it. It stays the same during a conversation, so it's only
// paid for in full once.

import { db } from '../db/client';
import { isPatternId, patternById, type PatternId } from '../logic/patterns/catalogue';
import { problemByNumber, problemUrl } from '../logic/patterns/problems';
import { readableBy } from '../queries/repository-access';
import type { FileNode } from '../types/index';
import { splitFilename } from '../utils/code';
import { readSnippets } from '../utils/lesson-content';
import { numbered } from './logic';
import type { LogicContent } from './types';

const MAX_FILES = 40;
const MAX_IDEAS = 6;

/** Null if there is no such project, or if they may not see it. */
export async function tutorBackground(userId: string, repositoryId: string, lessonId: string | undefined): Promise<string | null> {
  const [repository, lessons] = await Promise.all([
    db.repository.findUnique({
      where: { id: repositoryId, AND: readableBy(userId) },
      select: { fullName: true, description: true, source: true, graph: { select: { files: true, conceptTags: true } } },
    }),
    db.lesson.findMany({
      where: { module: { course: { repositoryId } } },
      orderBy: [{ module: { order: 'asc' } }, { order: 'asc' }],
      select: { id: true, title: true, patterns: true },
    }),
  ]);
  if (!repository) return null;

  const open = lessons.find((l) => l.id === lessonId);
  const files = ((repository.graph?.files ?? []) as unknown as FileNode[])
    .filter((f) => !f.isConfig)
    .sort((a, b) => b.complexity - a.complexity)
    .slice(0, MAX_FILES);
  const ideas = [...new Set([...(open?.patterns ?? []), ...lessons.flatMap((l) => l.patterns)])].filter(isPatternId).slice(0, MAX_IDEAS);

  return [
    repository.source === 'SNIPPET'
      ? 'Project: code that this person pasted in themselves'
      : `Project: ${repository.fullName}\nDescription: ${repository.description || 'none'}\nUses: ${repository.graph?.conceptTags.join(', ') || 'unknown'}`,
    section('Its main files', files.map((f) => `${f.path} (${f.purpose})`)),
    section('Lessons in the course', lessons.slice(0, 60).map((l) => l.title)),
    open ? await describeLesson(open.id) : '',
    section('LeetCode problems you may suggest', ideas.flatMap(problemLines)),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function section(title: string, lines: string[]): string {
  return lines.length ? `${title}\n${lines.map((line) => `- ${line}`).join('\n')}` : '';
}

async function describeLesson(id: string): Promise<string> {
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id },
    select: { title: true, summary: true, logic: true, codeSnippets: true },
  });
  const logic = lesson.logic as unknown as LogicContent | null;
  // With the line numbers that the lesson shows, so that both mean the same by "line 4"
  const code = logic
    ? [`<file path="${logic.target.path}">\n${numbered(logic.target.code)}\n</file>`]
    : readSnippets(lesson.codeSnippets).map(({ filename, code }) => {
        const { path, line } = splitFilename(filename);
        return `<file path="${path}">\n${numbered(code, line)}\n</file>`;
      });
  return [`They have this lesson open: “${lesson.title}”`, lesson.summary, logic?.insight, ...code].filter(Boolean).join('\n\n');
}

function problemLines(id: PatternId): string[] {
  const { name, problems } = patternById(id);
  return problems.slice(0, 3).map(([number, link]) => {
    const problem = problemByNumber(number)!;
    return `[${number}. ${problem.title}](${problemUrl(problem)}), ${problem.difficulty}, about “${name}”: ${link}`;
  });
}
