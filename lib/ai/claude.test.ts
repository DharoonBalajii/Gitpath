import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod/v4';
import { startFakeClaude, type FakeAnswer, type FakeClaude } from './testing/fake-claude';
import type { AIProvider } from './types';

let fake: FakeClaude;
let claude: AIProvider;
let answer: FakeAnswer;

beforeEach(async () => {
  fake = await startFakeClaude(() => answer);
  vi.stubEnv('ANTHROPIC_BASE_URL', fake.url);
  vi.stubEnv('ANTHROPIC_API_KEY', 'not-a-real-key');
  vi.stubEnv('CLAUDE_MODEL', '');
  vi.resetModules();
  ({ claude } = await import('./claude'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await fake.close();
});

const request = { instructions: 'Name a fruit.', input: 'A yellow one', schema: z.object({ fruit: z.string() }) };
const limits = { maxTokens: 1000, effort: 'low' as const };

describe('one answer', () => {
  it('asks Haiku for JSON, with the part that repeats marked for the cache', async () => {
    answer = { text: { fruit: 'banana' } };
    const reply = await claude.answer(request, limits);
    expect(reply.text).toBe('{"fruit":"banana"}');
    expect(reply.error).toBeUndefined();

    const [sent] = fake.requests;
    expect(sent).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 1000,
      system: [{ type: 'text', text: 'Name a fruit.', cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: 'A yellow one' }],
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
    // Haiku 5.5 refuses requests that have these
    for (const setting of ['temperature', 'top_p', 'top_k', 'thinking']) expect(sent).not.toHaveProperty(setting);
  });

  it('counts every kind of token at its own price', async () => {
    answer = {
      text: { fruit: 'banana' },
      usage: { input_tokens: 1000, cache_creation_input_tokens: 2000, cache_read_input_tokens: 3000, output_tokens: 4000 },
    };
    const { usage } = await claude.answer(request, limits);
    expect(usage).toEqual({ input: 1000, cacheWrite: 2000, cacheRead: 3000, output: 4000 });
    // 1000 × $0.10 + 2000 × $0.125 + 3000 × $0.01 + 4000 × $0.50, all per million
    expect(claude.costOf(usage)).toBe(100 + 250 + 30 + 2000);
  });

  it.each([
    ['refusal', 'refused'],
    ['max_tokens', 'failed'],
    ['schema_enforcement_failed', 'failed'],
  ])('doesn’t use an answer that ended with %s, but still counts it', async (stopReason, problem) => {
    answer = { text: '{"fru', stopReason };
    const reply = await claude.answer(request, limits);
    expect(reply.error).toMatchObject({ problem });
    expect(reply.usage.output).toBe(50);
  });

  it.each([
    [401, 'invalid x-api-key', 'off', 1],
    [400, 'Your credit balance is too low to access the Anthropic API.', 'off', 1],
    [400, 'messages: field required', 'failed', 1],
    // Tried twice more before giving up
    [429, 'Too many requests', 'busy', 3],
    [529, 'Overloaded', 'busy', 3],
  ])('explains a %i error (%s)', async (status, message, problem, tries) => {
    answer = { status, message };
    await expect(claude.answer(request, limits)).rejects.toMatchObject({ name: 'AIError', problem });
    expect(fake.requests).toHaveLength(tries);
  });
});

describe('a conversation', () => {
  const chat = (signal?: AbortSignal) =>
    claude.chat({ instructions: 'Be kind.', background: 'About fruit.', messages: [{ role: 'user', content: 'Hello' }], signal }, limits);

  it('comes in pieces, with what it used at the end', async () => {
    answer = { text: 'Bananas are yellow and grow in bunches.', usage: { output_tokens: 12, cache_read_input_tokens: 700 } };
    const pieces: string[] = [];
    const stream = chat();
    let next = await stream.next();
    while (!next.done) {
      pieces.push(next.value);
      next = await stream.next();
    }
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join('')).toBe('Bananas are yellow and grow in bunches.');
    expect(next.value.usage).toMatchObject({ cacheRead: 700, output: 12 });
    expect(fake.requests[0]?.system.map((part) => part.text)).toEqual(['Be kind.', 'About fruit.']);
  });

  it('explains why there is no answer', async () => {
    answer = { status: 529, message: 'Overloaded' };
    expect(await chat().next()).toMatchObject({ done: true, value: { text: '', error: { problem: 'busy' }, usage: { input: 0, output: 0 } } });
  });

  it('counts what was written until someone left', async () => {
    answer = { text: 'x'.repeat(600), pauseAfter: 300 };
    const leave = new AbortController();
    const stream = chat(leave.signal);
    let received = '';
    let next = await stream.next();
    while (!next.done) {
      received += next.value;
      if (received.length === 300) leave.abort();
      next = await stream.next();
    }
    expect(next.value.text).toBe(received);
    expect(next.value.usage).toMatchObject({ input: 100, output: 100 });
  });
});
