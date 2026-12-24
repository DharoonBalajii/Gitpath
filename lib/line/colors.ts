/** The six lines. Values match the [data-line] rules in globals.css. */
export type LineColor = 'yellow' | 'tomato' | 'sky' | 'green' | 'orchid' | 'rose';

/** Yellow is the trunk, so modules start from tomato and work through the rest. */
const MODULE_LINES: readonly LineColor[] = ['tomato', 'sky', 'green', 'orchid'];

export function moduleLine(index: number): LineColor {
  return MODULE_LINES[index % MODULE_LINES.length] ?? 'tomato';
}
