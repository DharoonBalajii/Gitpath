import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod/v4';
import { aiProvider, generateJson, streamChat } from './index';
import { AIError, type Reply } from './types';

const saved = vi.hoisted(() => ({ cache: new Map<string, unknown>(), usage: [] as Record<string, unknown>[] }));
const setAside = vi.hoisted(() => vi.fn());
const settle = vi.hoisted(() => vi.fn());
const provider = vi.hoisted(() => ({ label: 'Test', model: 'test-model', costOf: ({ output }: { output: number }) => output, answer: vi.fn(), chat: vi.fn() }));

vi.mock('../db/client', () => ({
  db: {
    aICache: {
      findUnique: async ({ where }: { where: { key: string } }) => (saved.cache.has(where.key) ? { value: saved.cache.get(where.key) } : null),
      upsert: async ({ create }: { create: { key: string; value: unknown } }) => saved.cache.set(create.key, create.value),
    },
    aIUsage: { create: async ({ data }: { data: Record<string, unknown> }) => saved.usage.push(data) },
  },
}));
vi.mock('./budget', () => ({ setAside, settle }));
vi.mock('./claude', () => ({ claude: provider }));
vi.mock('./compatible', () => ({ compatible: { label: 'Other' } }));
vi.mock('../logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const usage = { input: 10, cacheWrite: 0, cacheRead: 0, output: 200 };
const schema = z.object({ fruit: z.string() });
const request = { task: 'outline' as const, userId: 'ana', instructions: 'Name a fruit.', input: 'yellow', schema, shareable: true };

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('AI_PROVIDER', 'claude');
  vi.clearAllMocks();
  saved.cache.clear();
  saved.usage.length = 0;
  setAside.mockImplementation(async (micros: number) => ({ keys: ['today'], micros }));
  provider.answer.mockResolvedValue({ text: '{"fruit":"banana"}', usage } satisfies Reply);
});

describe('choosing a provider', () => {
  const none = { AI_PROVIDER: '', ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', ANTHROPIC_PROFILE: '', AI_API_KEY: '', AI_API_KEY_1: '', OPENROUTER_API_KEY: '', DEEPSEEK_API_KEY: '' };
  it.each([
    [{}, undefined],
    [{ ANTHROPIC_API_KEY: 'key' }, 'Test'],
    [{ AI_API_KEY: 'key' }, 'Other'],
    [{ AI_API_KEY: 'key', ANTHROPIC_API_KEY: 'key' }, 'Test'],
    [{ AI_PROVIDER: 'compatible', AI_API_KEY: 'key', ANTHROPIC_API_KEY: 'key' }, 'Other'],
    // Signed in with `ant auth login`, which leaves no trace in the environment
    [{ AI_PROVIDER: 'Claude' }, 'Test'],
    [{ AI_PROVIDER: 'none', ANTHROPIC_API_KEY: 'key' }, undefined],
  ])('with %o', (env, label) => {
    for (const [name, value] of Object.entries({ ...none, ...env })) vi.stubEnv(name, value);
    expect(aiProvider()?.label).toBe(label);
  });
});

describe('an answer', () => {
  it('is paid for once, and then reused', async () => {
    expect(await generateJson(request)).toEqual({ fruit: 'banana' });
    expect(await generateJson({ ...request, userId: 'ben' })).toEqual({ fruit: 'banana' });
    expect(provider.answer).toHaveBeenCalledOnce();
    expect(saved.usage).toHaveLength(1);
    expect(saved.usage[0]).toMatchObject({ userId: 'ana', task: 'outline', costMicros: 200, outputTokens: 200, outcome: 'ok' });
  });

  it('isn’t kept when it’s about private code', async () => {
    await generateJson({ ...request, shareable: false });
    await generateJson({ ...request, shareable: false });
    expect(provider.answer).toHaveBeenCalledTimes(2);
    expect(saved.cache.size).toBe(0);
  });

  it('sets the most it could cost aside first, and corrects that afterwards', async () => {
    await generateJson(request);
    expect(setAside).toHaveBeenCalledWith(8000, 'ana');
    expect(settle).toHaveBeenCalledWith({ keys: ['today'], micros: 8000 }, 200);
  });

  it('isn’t asked for once the budget is used up', async () => {
    setAside.mockRejectedValue(new AIError('budget', 'Used up'));
    await expect(generateJson(request)).rejects.toMatchObject({ problem: 'budget' });
    expect(provider.answer).not.toHaveBeenCalled();
  });

  it('still counts when it can’t be used', async () => {
    provider.answer.mockResolvedValue({ text: '{"fru', usage, error: new AIError('failed', 'Cut off') });
    await expect(generateJson(request)).rejects.toMatchObject({ problem: 'failed' });
    expect(settle).toHaveBeenCalledWith(expect.anything(), 200);
    expect(saved.usage[0]).toMatchObject({ costMicros: 200, outcome: 'failed' });
    expect(saved.cache.size).toBe(0);
  });

  it('gives back everything that was set aside if the request fails', async () => {
    provider.answer.mockRejectedValue(new AIError('busy', 'Overloaded'));
    await expect(generateJson(request)).rejects.toMatchObject({ problem: 'busy' });
    expect(settle).toHaveBeenCalledWith(expect.anything(), 0);
    expect(saved.usage[0]).toMatchObject({ costMicros: 0, outcome: 'busy' });
  });

  it.each([
    ['a code block around it', '```json\n{"fruit":"fig"}\n```'],
    ['a sentence before it', 'Here you go: {"fruit":"fig"}'],
  ])('can have %s', async (_, text) => {
    provider.answer.mockResolvedValue({ text, usage });
    expect(await generateJson(request)).toEqual({ fruit: 'fig' });
  });

  it('has to have the right form', async () => {
    provider.answer.mockResolvedValue({ text: '{"vegetable":"leek"}', usage });
    await expect(generateJson(request)).rejects.toMatchObject({ problem: 'failed' });
    expect(saved.cache.size).toBe(0);
  });

  it('needs some AI to be set up', async () => {
    vi.stubEnv('AI_PROVIDER', 'none');
    await expect(generateJson(request)).rejects.toMatchObject({ problem: 'off' });
  });
});

describe('a conversation', () => {
  const chat = { task: 'tutor' as const, userId: 'ana', instructions: '', background: '', messages: [{ role: 'user' as const, content: 'Hi' }] };
  async function* pieces(reply: Reply) {
    yield 'Hel';
    yield 'lo';
    return reply;
  }

  it('is passed on in pieces and counted at the end', async () => {
    provider.chat.mockReturnValue(pieces({ text: 'Hello', usage }));
    const received: string[] = [];
    for await (const piece of streamChat(chat)) received.push(piece);
    expect(received).toEqual(['Hel', 'lo']);
    expect(settle).toHaveBeenCalledWith(expect.anything(), 200);
    expect(saved.usage[0]).toMatchObject({ task: 'tutor', costMicros: 200 });
  });

  it('counts in full if nobody waits for the end', async () => {
    provider.chat.mockReturnValue(pieces({ text: 'Hello', usage }));
    for await (const _ of streamChat(chat)) break;
    expect(settle).toHaveBeenCalledWith(expect.anything(), 2000);
  });

  it('is counted too when it’s cut off', async () => {
    provider.chat.mockReturnValue(pieces({ text: 'Hello', usage, error: new AIError('failed', 'Cut off') }));
    await expect(async () => {
      for await (const _ of streamChat(chat));
    }).rejects.toMatchObject({ problem: 'failed' });
    expect(saved.usage[0]).toMatchObject({ costMicros: 200, outcome: 'failed' });
  });
});
