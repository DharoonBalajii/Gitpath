// Writes a lesson about how a few files work together.

import * as path from 'path';
import { AIError, generateJson } from '../ai';
import type { CodeSnippet } from '../types/index';
import { numbered } from './logic';
import { ARCHITECTURE } from './prompts';
import { draftsFromAI } from './quiz';
import { architectureSchema, type WrittenArchitecture } from './schemas';
import type { FlowStep, WritingContext, WrittenLesson } from './types';

export interface ArchitectureTopic {
  title: string;
  description: string;
  files: { path: string; content: string }[];
}

/** Longer pieces are hard to take in, whatever they're about */
const MAX_PART_LINES = 30;
/** All files together, in characters. About 8,000 tokens, which cost less than a tenth of a cent. */
const MAX_CODE = 24_000;

export async function writeArchitectureLesson(topic: ArchitectureTopic, context: WritingContext): Promise<WrittenLesson> {
  // Without the code it could only make things up
  if (!topic.files.length) throw new AIError('failed', 'None of the files this lesson is about were kept.');
  const code = showFiles(topic.files);
  const written = await generateJson({
    task: 'architecture-lesson',
    userId: context.userId,
    shareable: context.shareable,
    instructions: ARCHITECTURE,
    input: `Project: ${context.project}\nTopic: ${topic.title}\nWhat it should explain: ${topic.description}\n\n${code}`,
    schema: architectureSchema,
  });

  return {
    status: 'COMPLETED',
    summary: written.summary.trim(),
    explanation: written.explanation.trim(),
    analogy: written.analogy.trim(),
    patterns: [],
    codeSnippets: written.parts.flatMap((part) => cutOut(part, topic.files) ?? []).slice(0, 4),
    flow: cleanFlow(written.flow),
    decisions: written.decisions
      .filter((d) => d.decision.trim())
      .slice(0, 2)
      .map((d) => ({ decision: d.decision, rationale: d.why, alternatives: listOf(d.alternative), tradeoffs: listOf(d.tradeoff) })),
    takeaways: written.takeaways.filter((t) => t.trim()).slice(0, 4),
    mistakes: written.mistakes.filter((m) => m.trim()).slice(0, 3),
    task: written.task.trim(),
    quizzes: await draftsFromAI(written.questions, 3, { ...context, code, shown: null, pattern: null }),
  };
}

function showFiles(files: ArchitectureTopic['files']): string {
  const share = Math.floor(MAX_CODE / files.length);
  return files
    .map(({ path: name, content }) => {
      const shown = content.length > share ? content.slice(0, content.lastIndexOf('\n', share)) : content;
      return `<file path="${name}">\n${numbered(shown)}\n</file>`;
    })
    .join('\n\n');
}

/** The code comes from the file itself, so it can't differ from what's really there. */
function cutOut({ file, from, to, explanation }: WrittenArchitecture['parts'][number], files: ArchitectureTopic['files']): CodeSnippet | null {
  const source = files.find((f) => f.path === file) ?? files.find((f) => f.path.endsWith(`/${file}`));
  if (!source) return null;
  const lines = source.content.split('\n');
  const start = Math.max(1, Math.min(from, to));
  const end = Math.min(lines.length, Math.max(from, to), start + MAX_PART_LINES - 1);
  const code = lines.slice(start - 1, end);
  const indent = Math.min(...code.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
  if (!Number.isFinite(indent)) return null;
  return {
    filename: `${source.path}:${start}`,
    language: path.extname(source.path).slice(1),
    code: code.map((line) => line.slice(indent)).join('\n').trimEnd(),
    highlight: [],
    explanation: explanation.trim(),
  };
}

function cleanFlow(steps: FlowStep[]): FlowStep[] {
  return steps
    .map(({ from, to, label }) => ({ from: from.trim(), to: to.trim(), label: label.trim() }))
    .filter(({ from, to }) => from && to && from !== to)
    .slice(0, 8);
}

function listOf(text: string): string[] {
  return text.trim() ? [text.trim()] : [];
}
