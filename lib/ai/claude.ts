// The only file that talks to Claude.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { claudeCost } from './pricing';
import { AIError, type AIProvider, type Reply, type Usage } from './types';

const MODEL = process.env.CLAUDE_MODEL?.trim() || 'claude-haiku-5-5';

let client: Anthropic | null = null;

/** Finds the key by itself: ANTHROPIC_API_KEY, or the sign-in of `ant auth login` */
function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
  return client;
}

export const claude: AIProvider = {
  label: 'Claude',
  model: MODEL,
  costOf: (usage) => claudeCost(MODEL, usage),

  async answer({ instructions, input, schema }, { maxTokens, effort }) {
    try {
      const message = await getClient().messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        // What's the same every time comes first and is marked, so it costs a tenth from the second time on
        system: [{ type: 'text', text: instructions, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: input }],
        output_config: { effort, format: zodOutputFormat(schema) },
      });
      return toReply(message);
    } catch (error) {
      throw toAIError(error);
    }
  },

  async *chat({ instructions, background, messages, signal }, { maxTokens, effort }) {
    const stream = getClient().messages.stream(
      {
        model: MODEL,
        max_tokens: maxTokens,
        system: [
          { type: 'text', text: instructions, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: background, cache_control: { type: 'ephemeral' } },
        ],
        messages,
        output_config: { effort },
      },
      { signal },
    );
    let text = '';
    try {
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          text += event.delta.text;
          yield event.delta.text;
        }
      }
      return toReply(await stream.finalMessage());
    } catch (error) {
      const problem = error instanceof Anthropic.APIUserAbortError ? undefined : toAIError(error);
      if (problem !== undefined && !(problem instanceof AIError)) throw problem;
      // Stopped halfway. What was sent, and what was written until then, still counts.
      const usage = toUsage(stream.currentMessage?.usage);
      return { text, usage: { ...usage, output: Math.max(usage.output, Math.ceil(text.length / 3)) }, error: problem };
    }
  },
};

function toReply(message: Anthropic.Message): Reply {
  const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  return { text, usage: toUsage(message.usage), error: problemWith(message) };
}

function problemWith({ stop_reason }: Anthropic.Message): AIError | undefined {
  switch (stop_reason) {
    case 'end_turn':
    case 'stop_sequence':
      return undefined;
    case 'refusal':
      return new AIError('refused', 'Claude wouldn’t answer this.');
    default:
      return new AIError('failed', `The answer stopped early (${stop_reason}).`);
  }
}

function toUsage(usage: Anthropic.Usage | undefined): Usage {
  return {
    input: usage?.input_tokens ?? 0,
    cacheWrite: usage?.cache_creation_input_tokens ?? 0,
    cacheRead: usage?.cache_read_input_tokens ?? 0,
    output: usage?.output_tokens ?? 0,
  };
}

function toAIError(error: unknown): unknown {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AIError('off', 'Claude didn’t accept the API key.');
  }
  if (error instanceof Anthropic.APIConnectionError) return new AIError('busy', 'Claude can’t be reached right now.');
  if (error instanceof Anthropic.APIError) {
    const isBusy = error.status === 429 || (error.status ?? 0) >= 500;
    // The account behind the key has run out of credit
    if (/credit balance/i.test(error.message)) return new AIError('off', 'The Claude account has no credit left.');
    return new AIError(isBusy ? 'busy' : 'failed', isBusy ? 'Claude is busy right now.' : error.message);
  }
  return error;
}
