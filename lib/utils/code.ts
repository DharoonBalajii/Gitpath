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
