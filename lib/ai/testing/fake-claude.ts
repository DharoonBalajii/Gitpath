// A stand-in for Claude's API, for tests. The real client talks to it, and nothing is charged.

import { createServer, type ServerResponse } from 'http';
import type { AddressInfo } from 'net';

export interface FakeRequest {
  model: string;
  max_tokens: number;
  system: { type: 'text'; text: string; cache_control?: unknown }[];
  messages: { role: string; content: string }[];
  output_config?: { effort?: string; format?: { type: string; schema: unknown } };
  stream?: boolean;
  [other: string]: unknown;
}

export interface FakeAnswer {
  /** An object is sent as JSON */
  text?: string | object;
  stopReason?: string;
  usage?: Partial<Record<'input_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens' | 'output_tokens', number>>;
  /** An error instead of an answer */
  status?: number;
  message?: string;
  /** Streams this much of the text and then stays silent, like a slow answer */
  pauseAfter?: number;
}

export interface FakeClaude {
  url: string;
  requests: FakeRequest[];
  close(): Promise<void>;
}

const USAGE = { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 50 };

export async function startFakeClaude(answer: (request: FakeRequest) => FakeAnswer, port = 0): Promise<FakeClaude> {
  const requests: FakeRequest[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const request = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as FakeRequest;
    requests.push(request);

    const reply = answer(request);
    if (reply.status) {
      res.writeHead(reply.status, { 'content-type': 'application/json', 'retry-after-ms': '1' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: reply.message ?? 'It went wrong' } }));
      return;
    }

    const text = typeof reply.text === 'object' ? JSON.stringify(reply.text) : (reply.text ?? '');
    const message = {
      id: 'msg_fake', type: 'message', role: 'assistant', model: request.model,
      content: [{ type: 'text', text, citations: null }],
      stop_reason: reply.stopReason ?? 'end_turn', stop_sequence: null,
      usage: { ...USAGE, ...reply.usage },
    };
    if (request.stream) return stream(res, message, reply.pauseAfter);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(message));
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

function stream(
  res: ServerResponse,
  message: { content: { text: string }[]; usage: typeof USAGE; stop_reason: string },
  pauseAfter = Infinity,
): void {
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const { text } = message.content[0]!;
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  send('message_start', { message: { ...message, content: [], stop_reason: null, usage: { ...message.usage, output_tokens: 1 } } });
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  for (const piece of text.slice(0, pauseAfter).match(/[\s\S]{1,12}/g) ?? []) {
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: piece } });
  }
  if (pauseAfter < text.length) return;
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: { output_tokens: message.usage.output_tokens } });
  send('message_stop', {});
  res.end();
}
