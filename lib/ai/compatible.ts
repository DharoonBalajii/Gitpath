// The other providers: Gemini, OpenRouter, DeepSeek, or a model of your own.
// They all understand the same kind of request. Keys take turns, see key-rotator.ts.

import * as z from 'zod/v4';
import { AI_MODEL, callAI, createAIClient } from './client';
import { AIError, type AIProvider, type Usage } from './types';

/** Some of these think a lot first, and that counts toward the limit */
const ROOM_TO_THINK = 3;

export const compatible: AIProvider = {
  label: 'OpenAI-compatible',
  model: AI_MODEL,
  // Free, or paid somewhere this app can't see
  costOf: () => 0,

  async answer({ instructions, input, schema }, { maxTokens }) {
    const usage: Usage = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
    try {
      const text = await callAI(
        [
          {
            role: 'system',
            content: `${instructions}\n\nAnswer with JSON only, in the form that this JSON Schema describes:\n${JSON.stringify(z.toJSONSchema(schema))}`,
          },
          { role: 'user', content: input },
        ],
        {
          maxTokens: maxTokens * ROOM_TO_THINK,
          temperature: 0.3,
          onUsage: ({ prompt_tokens, completion_tokens }) => {
            usage.input += prompt_tokens;
            usage.output += completion_tokens;
          },
        },
      );
      return { text, usage };
    } catch (error) {
      throw toAIError(error);
    }
  },

  async *chat({ instructions, background, messages, signal }, { maxTokens }) {
    let text = '';
    try {
      const stream = await createAIClient().chat.completions.create(
        {
          model: AI_MODEL,
          messages: [{ role: 'system', content: `${instructions}\n\n${background}` }, ...messages],
          max_tokens: maxTokens * ROOM_TO_THINK,
          temperature: 0.4,
          stream: true,
        },
        { signal },
      );
      for await (const chunk of stream) {
        const piece = chunk.choices[0]?.delta.content;
        if (!piece) continue;
        text += piece;
        yield piece;
      }
    } catch (error) {
      if (!signal?.aborted) throw toAIError(error);
    }
    return { text, usage: { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 } };
  },
};

function toAIError(error: unknown): AIError {
  const message = error instanceof Error ? error.message : String(error);
  return new AIError(/exhausted|quota|rate|429|timeout|5\d\d/i.test(message) ? 'busy' : 'failed', message);
}
