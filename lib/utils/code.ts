/** Turns line numbers into runs, so neighbouring lines share one highlight: [2,3,7] → 2–3, 7–7 */
export function lineRuns(lines: readonly number[]): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = [];
  for (const n of [...new Set(lines)].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && n === last.to + 1) last.to = n;
    else runs.push({ from: n, to: n });
  }
  return runs;
}

/** A snippet's filename can end with the line that it starts on: "lib/cart.ts:40" */
export function splitFilename(filename: string): { path: string; line: number } {
  const [, path, line] = /^(.*):(\d+)$/.exec(filename) ?? [];
  return path && line ? { path, line: Number(line) } : { path: filename, line: 1 };
}

/** Code for the middle of a text, between backticks. As in Markdown, code that has some of its own gets more around it. */
export function asCode(code: string): string {
  const inside = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(inside + 1);
  return inside ? `${fence} ${code} ${fence}` : fence + code + fence;
}

/** The parts of a text with `code` in it. Every second one is code. */
export function splitCode(text: string): string[] {
  const parts = text.split(/(`{2,}) ?([^]+?) ?\1(?!`)|`([^`]+)`/);
  // Each piece of code takes up three places: what goes around it, and the code in one of the other two
  return parts.flatMap((part, i) => (i % 4 === 0 ? [part ?? ''] : i % 4 === 2 ? [part ?? parts[i + 1] ?? ''] : []));
}
