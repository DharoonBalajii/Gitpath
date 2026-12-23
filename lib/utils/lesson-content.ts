import type { ArchitecturalDecision, CodeSnippet } from '../types/index';

/**
 * Lessons are written by an AI model and stored the way it returned them, so a
 * field can be missing or the wrong shape: a list written as one sentence, or a
 * null where line numbers should be. These turn whatever is there into
 * something a page can rely on.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A list of text. A single value becomes a list of one, and blanks are dropped. */
export function asList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [value];
  return items
    .filter((item) => ['string', 'number', 'boolean'].includes(typeof item))
    .map((item) => String(item).trim())
    .filter((item) => item !== '');
}

export function readSnippets(value: unknown): CodeSnippet[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter((snippet) => asText(snippet.code).trim() !== '')
    .map((snippet) => ({
      filename: asText(snippet.filename),
      language: asText(snippet.language),
      code: asText(snippet.code),
      highlight: Array.isArray(snippet.highlight)
        ? snippet.highlight.filter((n): n is number => Number.isInteger(n))
        : [],
      explanation: asText(snippet.explanation),
    }));
}

export function readDecisions(value: unknown): ArchitecturalDecision[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter((item) => asText(item.decision).trim() !== '')
    .map((item) => ({
      decision: asText(item.decision),
      rationale: asText(item.rationale),
      alternatives: asList(item.alternatives),
      tradeoffs: asList(item.tradeoffs),
    }));
}

/**
 * Whether this is a stand-in for a lesson that couldn't be written. Courses from before
 * lessons were written one by one can still have them.
 */
export function isUnwritten(explanation: string): boolean {
  return explanation.includes('Detailed content is being generated');
}

/** Drops a heading at the very top that only repeats the lesson's title. */
export function withoutTitle(markdown: string, title: string): string {
  const heading = /^\s*#+[ \t]+(.+?)[ \t#]*(?:\n|$)/.exec(markdown);
  if (heading?.[1]?.trim().toLowerCase() !== title.trim().toLowerCase()) return markdown;
  return markdown.slice(heading[0].length).trimStart();
}
