// What Claude models cost, from https://claude.com/pricing (December 2026).
// A dollar per million tokens is a millionth of a dollar per token, so no conversion is needed.

import type { Usage } from './types';

interface Price {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  /** Some models cost more once a request is longer than this */
  long?: { above: number; times: number };
}

const PRICES: Record<string, Price> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01, long: { above: 100_000, times: 5 } },
  'claude-haiku-4-5': { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
};

/** Counts as expensive, so that a spending limit still holds for a model that isn't listed */
const UNKNOWN: Price = { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 };

/** In millionths of a dollar, rounded up */
export function claudeCost(model: string, usage: Usage): number {
  const price = PRICES[model] ?? UNKNOWN;
  const sent = usage.input + usage.cacheWrite + usage.cacheRead;
  const times = price.long && sent > price.long.above ? price.long.times : 1;
  const cost =
    usage.input * price.input + usage.cacheWrite * price.cacheWrite + usage.cacheRead * price.cacheRead + usage.output * price.output;
  return Math.ceil(cost * times);
}

/** Roughly how many tokens a text is. Rather too many than too few: code has more of them than prose. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 2.8);
}

/** "$0.0021", "$1.40": enough digits to see something */
export function dollars(micros: number): string {
  const amount = micros / 1_000_000;
  return `$${amount.toFixed(amount !== 0 && amount < 0.1 ? 4 : 2)}`;
}
