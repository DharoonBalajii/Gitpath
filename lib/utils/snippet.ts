// What can be pasted in. Shared by the page and the API.

import type { CodeLanguage } from '../logic/code/parser';

export const MAX_SNIPPET_LENGTH = 20_000;

/** TSX isn't in here: people think of it as TypeScript, and it's found out from the code */
export const SNIPPET_LANGUAGES: { id: CodeLanguage; name: string }[] = [
  { id: 'javascript', name: 'JavaScript' },
  { id: 'typescript', name: 'TypeScript' },
  { id: 'python', name: 'Python' },
  { id: 'java', name: 'Java' },
  { id: 'go', name: 'Go' },
];
