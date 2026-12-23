/**
 * Runs probed code and reports what it did, step by step.
 *
 * The code runs in QuickJS, a small JavaScript engine compiled to WebAssembly. It has no way out:
 * no network, no files, no page, no Node. So it's safe to run code from a stranger's repo on the
 * server, and safe to run what someone types in their own browser. Both use this same file.
 */

import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-wasmfile-release-sync';
import type { Outcome, Trace } from '../types';
import { PRELUDE } from './prelude';

const MEMORY = 32 * 1024 * 1024;
const STACK = 256 * 1024;
const TIME_LIMIT_MS = 1_000;
/** For writing down the result once the code itself has been stopped */
const GRACE_MS = 500;
const TOO_SLOW = 'It takes too long to finish';

let engine: Promise<QuickJSWASMModule> | null = null;

function load(): Promise<QuickJSWASMModule> {
  engine ??= newQuickJSWASMModuleFromVariant(variant).catch((error: unknown) => {
    engine = null;
    throw error;
  });
  return engine;
}

/** Runs `call` with `probed` already loaded. Never throws because of what the code does. */
export async function run(probed: string, call: string): Promise<Trace> {
  const quickjs = await load();
  try {
    return follow(quickjs, probed, call);
  } catch (error) {
    // The engine itself gave up, which it can do on very deep nesting. A broken one can't be used again.
    engine = null;
    return stoppedTrace(error instanceof Error && /memory/i.test(error.message) ? 'It uses too much memory' : TOO_SLOW);
  }
}

function follow(quickjs: QuickJSWASMModule, probed: string, call: string): Trace {
  const runtime = quickjs.newRuntime();
  let vm: QuickJSContext | undefined;
  try {
    runtime.setMemoryLimit(MEMORY);
    runtime.setMaxStackSize(STACK);
    vm = runtime.newContext();
    return new Session(runtime, vm).run(probed, call);
  } finally {
    vm?.dispose();
    runtime.dispose();
  }
}

class Session {
  private deadline = Date.now() + TIME_LIMIT_MS;
  private isLate = false;

  constructor(
    private readonly runtime: QuickJSRuntime,
    private readonly vm: QuickJSContext,
  ) {
    runtime.setInterruptHandler(() => {
      if (Date.now() < this.deadline) return false;
      this.isLate = true;
      return true;
    });
  }

  run(probed: string, call: string): Trace {
    this.evaluate(PRELUDE);
    if (this.evaluate(probed) && this.evaluate(call, '__host.settle(__given)')) {
      do this.finishPromises();
      while (!this.isLate && this.evaluate('__host.tick()') === 'true');
    }

    const ranOut = this.isLate;
    this.deadline = Date.now() + GRACE_MS;
    const report = this.evaluate('__host.finish()');
    if (!report) return stoppedTrace(TOO_SLOW);
    const trace = JSON.parse(report) as Trace;
    return ranOut ? { ...trace, outcome: { kind: 'stopped', text: TOO_SLOW } } : trace;
  }

  /**
   * Runs code and gives back what it came to, as text, or null if it threw.
   * With `then`, that runs next and can use the value as `__given`.
   */
  private evaluate(code: string, then?: string): string | null {
    const { vm } = this;
    const result = vm.evalCode(code);
    if (result.error) {
      this.give(result.error, '__host.fail(__given)');
      return null;
    }
    if (then) {
      this.give(result.value, then);
      return 'done';
    }
    try {
      return vm.getString(result.value) || 'done';
    } finally {
      result.value.dispose();
    }
  }

  private give(handle: Parameters<QuickJSContext['dump']>[0], code: string) {
    const { vm } = this;
    try {
      vm.setProp(vm.global, '__given', handle);
    } finally {
      handle.dispose();
    }
    const result = vm.evalCode(code);
    (result.error ?? result.value).dispose();
  }

  /** Runs whatever is waiting on promises that have settled */
  private finishPromises() {
    while (!this.isLate && this.runtime.hasPendingJob()) {
      const result = this.runtime.executePendingJobs(200);
      if (result.error) result.error.dispose();
    }
  }
}

function stoppedTrace(text: string): Trace {
  const outcome: Outcome = { kind: 'stopped', text };
  return { steps: [], calls: [], outcome, truncated: false };
}
