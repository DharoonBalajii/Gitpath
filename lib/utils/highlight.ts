// Colours for code, without a library. It doesn't understand code, it only knows what words,
// strings and comments look like, which is enough to read by.

const SCRIPT =
  'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|await|async|import|from|export|default|new|class|extends|implements|interface|type|enum|public|private|protected|readonly|static|true|false|null|undefined|void|of|in|typeof|instanceof|try|catch|finally|throw|yield|as|this|super';
const WORDS = {
  script: SCRIPT,
  python:
    'def|return|if|elif|else|for|while|in|not|and|or|is|break|continue|import|from|as|class|lambda|with|try|except|finally|raise|yield|pass|global|nonlocal|async|await|True|False|None|self|del|assert|match|case',
  java: `${SCRIPT}|int|long|double|float|boolean|char|byte|short|String|final|abstract|package|throws|synchronized|record`,
  go: 'func|return|if|else|for|range|switch|case|break|continue|package|import|var|const|type|struct|interface|map|chan|go|defer|select|default|fallthrough|true|false|nil|string|int|int64|float64|bool|byte|rune|error',
};
const LANGUAGES: Record<string, keyof typeof WORDS> = { python: 'python', py: 'python', java: 'java', go: 'go' };

const COMMENT = { hash: '#[^\\n]*', slashes: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)' };
const LONG_STRING = { python: '"""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)', other: '`(?:[^`\\\\]|\\\\[\\s\\S])*`' };
const STRING = '"(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)*\'';

const patterns = new Map<string, RegExp>();

function patternFor(language: keyof typeof WORDS): RegExp {
  let pattern = patterns.get(language);
  if (!pattern) {
    const isPython = language === 'python';
    const comment = isPython ? COMMENT.hash : COMMENT.slashes;
    const string = `${isPython ? LONG_STRING.python : LONG_STRING.other}|${STRING}`;
    pattern = new RegExp(`(${comment})|(${string})|\\b(${WORDS[language]})\\b|\\b(\\d+(?:\\.\\d+)?)\\b`, 'g');
    patterns.set(language, pattern);
  }
  return pattern;
}

/** Each line of the code as HTML. Everything in it is escaped, apart from the tags added here. */
export function highlightLines(code: string, language: string): string[] {
  const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped
    .replace(patternFor(LANGUAGES[language.toLowerCase()] ?? 'script'), (all, comment?: string, string?: string, word?: string) => {
      const kind = comment ? 'c' : string ? 's' : word ? 'k' : 'n';
      // Something that runs over several lines has to start again on each of them
      return all.split('\n').map((part) => `<span class="tok-${kind}">${part}</span>`).join('\n');
    })
    .split('\n');
}
