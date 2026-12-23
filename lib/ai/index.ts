/**
 * Where the app asks an AI model for something. Every request goes through here, so every
 * one is checked against the spending limits, written down, and answered from memory if possible.
 */

import { createHash } from 'crypto';
import type { Prisma } from '@prisma/client';
import { db } from '../db/client';
import { logger } from '../logger';
import { setAside, settle, type SetAside } from './budget';
import { claude } from './claude';
import { compatible } from './compatible';
import { estimateTokens } from './pricing';
import { AIError, type AIProvider, type AITask, type ChatRequest, type JsonRequest, type Limits, type Reply, type Request } from './types';

export { AIError, type AIProblem } from './types';

/** The most an answer may be, thinking included, and how much thinking is worth paying for */
const LIMITS: Record<AITask, Limits> = {
  outline: { maxTokens: 8_000, effort: 'low' },
  'architecture-lesson': { maxTokens: 8_000, effort: 'low' },
  'logic-lesson': { maxTokens: 8_000, effort: 'low' },
  'fix-example': { maxTokens: 4_000, effort: 'low' },
  // Has to work the answers out, so this is where thinking pays
  'check-quiz': { maxTokens: 3_000, effort: 'medium' },
  tutor: { maxTokens: 2_000, effort: 'medium' },
  feedback: { maxTokens: 1_500, effort: 'low' },
};

/** The model in use, or null if none is set up. The app also works without one. */
export function aiProvider(): AIProvider | null {
  const { AI_PROVIDER, ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ANTHROPIC_PROFILE } = process.env;
  const hasOther = ['AI_API_KEY', 'AI_API_KEY_1', 'OPENROUTER_API_KEY', 'DEEPSEEK_API_KEY'].some((name) => process.env[name]?.trim());
  switch (AI_PROVIDER?.trim().toLowerCase()) {
    case 'claude':
      return claude;
    case 'compatible':
      return compatible;
    case 'none':
      return null;
    default:
      if (ANTHROPIC_API_KEY?.trim() || ANTHROPIC_AUTH_TOKEN?.trim() || ANTHROPIC_PROFILE?.trim()) return claude;
      return hasOther ? compatible : null;
  }
}

/** Asks for an answer in a fixed form. Throws an AIError if there isn't one. */
export async function generateJson<T>(request: JsonRequest<T>): Promise<T> {
  const provider = needProvider();
  const { task, instructions, input, schema } = request;

  const key = createHash('sha256').update(JSON.stringify([provider.model, task, instructions, input])).digest('hex');
  if (request.shareable) {
    const kept = await db.aICache.findUnique({ where: { key } });
    const value = kept && schema.safeParse(kept.value);
    if (value?.success) return value.data;
  }

  const text = await pay(provider, request, instructions + input, () => provider.answer(request, LIMITS[task]));
  const value = schema.safeParse(readJson(text));
  if (!value.success) {
    logger.warn('[ai] An answer had the wrong form', { task, model: provider.model, issues: value.error.issues.slice(0, 3) });
    throw new AIError('failed', 'The answer had the wrong form.');
  }

  if (request.shareable) {
    const data = { task, value: value.data as Prisma.InputJsonValue };
    await db.aICache.upsert({ where: { key }, create: { key, ...data }, update: data }).catch((error: unknown) => {
      logger.warn('[ai] Could not keep an answer', { task, error: String(error) });
    });
  }
  return value.data;
}

/** An answer in pieces, as it's being written. */
export async function* streamChat(request: ChatRequest): AsyncGenerator<string, void> {
  const provider = needProvider();
  const { task, instructions, background, messages } = request;
  const sent = instructions + background + messages.map((m) => m.content).join('');
  const reserved = await reserve(provider, request, sent);

  let reply: Reply | null = null;
  let failure: unknown;
  try {
    const pieces = provider.chat(request, LIMITS[task]);
    let next = await pieces.next();
    while (!next.done) {
      yield next.value;
      next = await pieces.next();
    }
    reply = next.value;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    await writeDown(provider, request, reserved, reply, failure);
  }
  if (reply.error) throw reply.error;
}

/* ── Paying ────────────────────────────────────────────────────────── */

function needProvider(): AIProvider {
  const provider = aiProvider();
  if (!provider) throw new AIError('off', 'No AI is set up.');
  return provider;
}

async function pay(provider: AIProvider, request: Request, sent: string, ask: () => Promise<Reply>): Promise<string> {
  const reserved = await reserve(provider, request, sent);
  let reply: Reply | null = null;
  let failure: unknown;
  try {
    reply = await ask();
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    await writeDown(provider, request, reserved, reply, failure);
  }
  if (reply.error) throw reply.error;
  return reply.text;
}

async function reserve(provider: AIProvider, { task, userId }: Request, sent: string): Promise<SetAside | null> {
  // The most it could come to: nothing from the cache, and an answer that's as long as it may be
  const most = provider.costOf({ input: 0, cacheWrite: estimateTokens(sent), cacheRead: 0, output: LIMITS[task].maxTokens });
  return most > 0 ? setAside(most, userId) : null;
}

/** Saves what a call used. Never throws: the answer matters more than the bookkeeping. */
async function writeDown(provider: AIProvider, { task, userId }: Request, reserved: SetAside | null, reply: Reply | null, failure: unknown) {
  const usage = reply?.usage ?? { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
  // Requests that fail outright aren't charged for. If nobody waited for the end there's no
  // knowing what it cost, so then it counts as the most it could have been.
  const cost = reply || failure ? provider.costOf(usage) : (reserved?.micros ?? 0);
  const problem = reply?.error ?? failure;
  try {
    if (reserved) await settle(reserved, cost);
    await db.aIUsage.create({
      data: {
        userId,
        task,
        model: provider.model,
        inputTokens: usage.input,
        cacheWriteTokens: usage.cacheWrite,
        cacheReadTokens: usage.cacheRead,
        outputTokens: usage.output,
        costMicros: cost,
        outcome: problem ? (problem instanceof AIError ? problem.problem : 'failed') : 'ok',
      },
    });
  } catch (error) {
    logger.error('[ai] Could not write down what a call used', { task, cost, error: String(error) });
  }
  if (problem) logger.warn('[ai] A request failed', { task, model: provider.model, error: String(problem) });
}

/** Undefined if there's no JSON in it. Some models put a code block around it, or a sentence before. */
function readJson(text: string): unknown {
  for (const candidate of [text, text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next one
    }
  }
  return undefined;
}
