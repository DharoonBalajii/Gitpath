import type { FlowStep } from '../lessons/types';

export interface FlowStop {
  name: string;
  /** What goes on from here. Null at the end of the line. */
  label: string | null;
}

/**
 * Turns "A to B, B to C" into one line with three stops. A step that starts somewhere other
 * than where the last one ended begins a new line.
 */
export function flowLines(steps: readonly FlowStep[]): FlowStop[][] {
  const lines: FlowStop[][] = [];
  for (const { from, to, label } of steps) {
    const last = lines.at(-1)?.at(-1);
    if (last && last.name.toLowerCase() === from.toLowerCase()) last.label = label;
    else lines.push([{ name: from, label }]);
    lines.at(-1)!.push({ name: to, label: null });
  }
  return lines;
}

/** Lesson.flow as it's stored. Older lessons don't have one. */
export function readFlow(value: unknown): FlowStep[] {
  return Array.isArray(value) ? (value as FlowStep[]) : [];
}
