import { describe, expect, it } from 'vitest';
import { highlightLines } from './highlight';

/** A line without the spans that were added. Any other tag stays, and fails the test. */
const plain = (html: string) => html.split(/<\/?span[^>]*>/).join('');

describe('colouring code', () => {
  it('marks words, strings, numbers and comments', () => {
    expect(highlightLines('const a = "x"; // 1', 'ts')).toEqual([
      '<span class="tok-k">const</span> a = <span class="tok-s">"x"</span>; <span class="tok-c">// 1</span>',
    ]);
  });

  it('never lets code through as HTML', () => {
    const [line] = highlightLines('"<img src=x onerror=alert(1)>" + `<b>`', 'ts');
    expect(line).not.toMatch(/<(?!\/?span)/);
    expect(plain(line!)).toBe('"&lt;img src=x onerror=alert(1)&gt;" + `&lt;b&gt;`');
  });

  it('knows that two slashes divide in Python, and that # starts a comment', () => {
    expect(highlightLines('half = n // 2  # down', 'python')).toEqual([
      'half = n // <span class="tok-n">2</span>  <span class="tok-c"># down</span>',
    ]);
  });

  it('starts a comment again on every line it covers', () => {
    expect(highlightLines('/* one\n two */ let', 'js')).toEqual([
      '<span class="tok-c">/* one</span>',
      '<span class="tok-c"> two */</span> <span class="tok-k">let</span>',
    ]);
  });

  it('keeps every line, also empty ones', () => {
    expect(highlightLines('a\n\nb', 'go')).toEqual(['a', '', 'b']);
  });
});
