/**
 * What can be seen at one step of a run: what just happened, in words, and what is in every
 * variable. Used in the browser, so it knows nothing about how the code was run.
 */

import type { Trace, TraceStep } from './types';

export interface Frame {
  /** The function it belongs to */
  name: string;
  vars: { name: string; value: string; isNew: boolean }[];
}

/** The functions that are busy at this step, outermost first */
export function framesAt({ steps, calls }: Trace, index: number): Frame[] {
  const now = steps[index];
  if (!now) return [];
  // While the clock moves on nothing is running, so show what was running before that
  const call = now.call || steps.slice(0, index).findLast((s) => s.call > 0)?.call;
  if (!call) return [];

  const busy = [call];
  for (let i = call - 1; i > 0; i--) {
    if (calls[i]!.depth === calls[busy[0]!]!.depth - 1) busy.unshift(i);
  }

  return busy.map((id) => {
    const values = new Map<string, string>();
    for (const step of steps.slice(0, index + 1)) {
      if (step.call === id) for (const [name, value] of Object.entries(step.vars ?? {})) values.set(name, value);
    }
    const changed = now.call === id ? (now.vars ?? {}) : {};
    return { name: calls[id]!.name, vars: [...values].map(([name, value]) => ({ name, value, isNew: name in changed })) };
  });
}

/** Longer values are only shown in the list of variables, where there's room */
const SHORT = 48;

/** What happened, as a sentence with code in backticks */
export function describeStep({ steps, calls }: Trace, step: TraceStep): string {
  const name = calls[step.call]?.name ?? '';
  const value = step.value ?? '';
  const changes = Object.entries(step.vars ?? {});
  switch (step.kind) {
    case 'enter': {
      const given = changes.filter(([, v]) => v.length <= SHORT).slice(0, 2);
      return `${code(name)} starts${given.length ? `, with ${listOf(given.map(([n, v]) => `${code(n)} set to ${code(v)}`))}` : ''}.`;
    }
    case 'line':
      return changes.length ? `${sayChanges(changes)}.` : 'This line runs. It doesn’t change any variable here.';
    case 'check': {
      const comesTo = `the check comes to ${code(value)}.`;
      return changes.length ? `${sayChanges(changes)}, and ${comesTo}` : capitalise(comesTo);
    }
    case 'each':
      return changes.length ? `The next one: ${sayChanges(changes, 'is')}.` : 'The loop goes round again.';
    case 'callback':
      return `${code(name)} gives ${code(value)}.`;
    case 'wait':
      return 'It waits here until the slow work is done.';
    case 'time':
      return `${Number(value).toLocaleString('en')} ${value === '1' ? 'millisecond goes' : 'milliseconds go'} by.`;
    case 'return':
      return `${code(name)} gives back ${code(value)}.`;
    case 'throw': {
      // It may be caught in the same function, which then goes on
      const goesOn = steps.slice(steps.indexOf(step) + 1).some((s) => s.call === step.call);
      return `${code(name)} ${goesOn ? 'runs into' : 'stops with'} an error: ${code(value)}.`;
    }
    case 'log':
      return `It prints ${code(value)}.`;
  }
}

/** What the whole call came to. Null if the last step has said so already. */
export function describeEnd({ steps, outcome }: Trace): string | null {
  if (outcome.kind !== 'value' || outcome.text === 'undefined') return null;
  const last = steps.at(-1);
  if (last?.kind === 'return' && last.value === outcome.text) return null;
  return `At the end, the call above comes to ${code(outcome.text)}.`;
}

function sayChanges(changes: [string, string][], verb = 'is now'): string {
  return listOf(changes.slice(0, 3).map(([name, value]) => (value.length <= SHORT ? `${code(name)} ${verb} ${code(value)}` : `${code(name)} has changed`)));
}

function listOf(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** Backticks can be part of the code itself, which would end it early */
function code(text: string): string {
  return `\`${text.replaceAll('`', '’')}\``;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
