import type { Components } from 'react-markdown';
import { CodeBlock } from './CodeBlock';

/** Shows a fenced block of code in Markdown the way the rest of the lesson shows code. */
export const MarkdownCode: Components['pre'] = ({ node, children }) => {
  const code = node?.children[0];
  if (code?.type !== 'element' || code.tagName !== 'code') return <pre>{children}</pre>;
  const text = code.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
  const language = /language-(\S+)/.exec(String(code.properties.className ?? ''))?.[1];
  return <CodeBlock code={text} language={language ?? 'code'} />;
};
