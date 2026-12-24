/**
 * Reads code into syntax trees with tree-sitter, the parser that editors use.
 * It copes with code that has mistakes in it, and works the same way for every language.
 */

import * as path from 'path';
import Parser from 'web-tree-sitter';

export type CodeLanguage = 'javascript' | 'typescript' | 'tsx' | 'python' | 'java' | 'go';

export type Node = Parser.SyntaxNode;

export const LANGUAGE_NAMES: Record<CodeLanguage, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  tsx: 'TypeScript',
  python: 'Python',
  java: 'Java',
  go: 'Go',
};

const EXTENSIONS: Record<string, CodeLanguage> = {
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'tsx',
  py: 'python', java: 'java', go: 'go',
};

/** The language of a file, if it's one whose logic can be read */
export function languageOf(filePath: string): CodeLanguage | null {
  if (filePath.endsWith('.d.ts')) return null;
  return EXTENSIONS[path.extname(filePath).slice(1).toLowerCase()] ?? null;
}

/**
 * One for the whole process. Starting tree-sitter replaces what its module exports, so a part of
 * the app that is bundled separately and imports it later would get something else entirely.
 */
interface Shared {
  TreeSitter: typeof Parser;
  grammars: Map<CodeLanguage, Promise<Parser.Language>>;
}
const g = globalThis as unknown as { __gitpathTreeSitter?: Shared };
const { TreeSitter, grammars } = (g.__gitpathTreeSitter ??= { TreeSitter: Parser, grammars: new Map() });

function grammar(language: CodeLanguage): Promise<Parser.Language> {
  let loading = grammars.get(language);
  if (!loading) {
    // From the folder the app runs in, because bundling moves this file somewhere else
    const file = path.join(process.cwd(), 'node_modules/tree-sitter-wasms/out', `tree-sitter-${language}.wasm`);
    // Starting it again does nothing
    loading = TreeSitter.init().then(() => TreeSitter.Language.load(file));
    loading.catch(() => grammars.delete(language));
    grammars.set(language, loading);
  }
  return loading;
}

/** Parses `code` and passes the tree to `read`. The tree is gone afterwards, so return only plain data. */
export async function withTree<T>(code: string, language: CodeLanguage, read: (root: Node) => T): Promise<T> {
  const loaded = await grammar(language);
  const parser = new TreeSitter();
  parser.setLanguage(loaded);
  const tree = parser.parse(code);
  try {
    return read(tree.rootNode);
  } finally {
    tree.delete();
    parser.delete();
  }
}
