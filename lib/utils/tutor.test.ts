import { describe, expect, it } from 'vitest';
import { conceptName, conceptPhrase } from './concepts';
import { readTutorEvents, spokenText, starterQuestions, type TutorEvent } from './tutor';

describe('starterQuestions', () => {
  it('asks about the lesson’s own file, concept and title', () => {
    expect(
      starterQuestions({ title: 'HTML Structure', files: ['index.html', 'README.md'], concepts: ['html-basics'] }),
    ).toEqual([
      'What does index.html do?',
      'Where does this repo use HTML basics?',
      'Can you explain “HTML Structure” more simply?',
    ]);
  });

  it('asks about the function in a lesson about one', () => {
    const [first, ...rest] = starterQuestions({ title: 'Count words', files: ['a.ts'], concepts: [], functionName: 'countWords' });
    expect(first).toBe('Can you walk me through countWords with an example?');
    expect(rest).toHaveLength(2);
  });

  it('asks what a safeguard is for, instead of asking for a LeetCode problem', () => {
    const about = (isSafeguard: boolean) => starterQuestions({ title: 'Read a note', files: ['a.ts'], concepts: [], functionName: 'readNote', isSafeguard }).join(' ');
    expect(about(false)).toContain('LeetCode');
    expect(about(true)).not.toContain('LeetCode');
    expect(about(true)).toContain('What could go wrong');
  });

  it('always offers three, even for a lesson with no files or concepts', () => {
    expect(starterQuestions({ title: 'Setup', files: [], concepts: [] })).toEqual([
      'Can you explain “Setup” more simply?',
      'Which file should I read first?',
      'How do the main parts fit together?',
    ]);
  });
});

describe('conceptPhrase', () => {
  it('reads naturally mid-sentence, where conceptName starts with a capital', () => {
    expect(conceptPhrase('job-queue')).toBe('job queue');
    expect(conceptName('job-queue')).toBe('Job queue');
    expect(conceptPhrase('rest-api')).toBe('REST API');
    expect(conceptName('rest-api')).toBe('REST API');
  });
});

describe('readTutorEvents', () => {
  /** A reply that arrives in these pieces, then ends or drops */
  const reply = (pieces: (string | Uint8Array)[], drops = false) =>
    new ReadableStream<Uint8Array>({
      pull(controller) {
        const piece = pieces.shift();
        if (piece !== undefined) controller.enqueue(typeof piece === 'string' ? new TextEncoder().encode(piece) : piece);
        else if (drops) controller.error(new Error('Connection lost'));
        else controller.close();
      },
    });

  const collect = async (body: ReadableStream<Uint8Array>) => {
    const events: TutorEvent[] = [];
    for await (const event of readTutorEvents(body)) events.push(event);
    return events;
  };

  it('reads several events from one piece', async () => {
    expect(await collect(reply(['data: {"delta":"Hi"}\n\ndata: {"done":true,"sessionId":"s1"}\n\n']))).toEqual([
      { delta: 'Hi' },
      { done: true, sessionId: 's1' },
    ]);
  });

  it('joins an event that was split between pieces', async () => {
    expect(await collect(reply(['data: {"del', 'ta":"Hi"}\n', '\ndata: {"done":true}\n\n']))).toEqual([
      { delta: 'Hi' },
      { done: true },
    ]);
  });

  it('joins a character that was split between pieces', async () => {
    const bytes = new TextEncoder().encode('data: {"delta":"é"}\n\n');
    const middle = bytes.indexOf(0xc3) + 1;
    expect(await collect(reply([bytes.slice(0, middle), bytes.slice(middle)]))).toEqual([{ delta: 'é' }]);
  });

  it('leaves out an event that never finished arriving', async () => {
    expect(await collect(reply(['data: {"delta":"Hi"}\n\ndata: {"del']))).toEqual([{ delta: 'Hi' }]);
  });

  it('hands over what arrived before the connection dropped, then throws', async () => {
    const events: TutorEvent[] = [];
    await expect(async () => {
      for await (const event of readTutorEvents(reply(['data: {"delta":"Hi"}\n\n'], true))) events.push(event);
    }).rejects.toThrow('Connection lost');
    expect(events).toEqual([{ delta: 'Hi' }]);
  });
});

describe('spokenText', () => {
  it('drops the symbols and keeps the words', () => {
    expect(spokenText('## The page\n\nOpen `index.html` and find the **img** tag.')).toBe(
      'The page\nOpen index.html and find the img tag.',
    );
    expect(spokenText('- one\n- two\n\n> three')).toBe('one\ntwo\nthree');
    expect(spokenText('See [the docs](https://example.com).')).toBe('See the docs.');
  });

  it('keeps code, including names with underscores and stars', () => {
    expect(spokenText('Run this:\n\n```js\nconst my_name = 2 * 3;\n```')).toBe('Run this:\nconst my_name = 2 * 3;');
  });
});
