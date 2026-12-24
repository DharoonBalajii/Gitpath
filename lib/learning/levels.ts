import type { LineColor } from '../line/colors';
import type { Level } from './types';

export const LEVEL_NAMES: Record<Level, string> = {
  0: 'Not met yet',
  1: 'Introduced',
  2: 'Practiced',
  3: 'Mastered',
};

/** The colour of a line that has got this far */
export const LEVEL_LINES: Record<Level, LineColor | undefined> = {
  0: undefined,
  1: 'tomato',
  2: 'sky',
  3: 'green',
};
