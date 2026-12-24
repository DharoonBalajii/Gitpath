/**
 * Runs inside the sandbox, before the code that is being followed.
 *
 * The probes that instrument.ts puts in the code call the functions defined here, and they
 * keep a list of what happened. Everything outside the language itself (the clock, random
 * numbers, timers, the console) is replaced, so the same code always does the same thing.
 */
export const MAX_STEPS = 300;
/** Past this many steps the code is taken to be stuck in a loop */
export const MAX_PROBES = 30_000;
export const MAX_DEPTH = 120;

export const PRELUDE = String.raw`
(() => {
  'use strict';
  const MAX_STEPS = ${MAX_STEPS}, MAX_PROBES = ${MAX_PROBES}, MAX_DEPTH = ${MAX_DEPTH};
  const steps = [], starts = [];
  const calls = [{ name: '', depth: -1, seen: new Map(), by: 0 }];
  // The call that did something last, and the one whose code runs now. They differ while a function waits.
  let current = 0, running = 0, probes = 0, line = 1, truncated = false, stopped = null;

  // Kept from before the code runs, in case it replaces them
  const { stringify } = JSON;
  const { isArray, from: listFrom } = Array;
  const { getPrototypeOf, keys: keysOf, prototype: { hasOwnProperty: owns } } = Object;
  const RealDate = Date, RealPromise = Promise, RealMap = Map, RealSet = Set, RealError = Error, RealRegExp = RegExp;

  /* ── Writing values out ─────────────────────────────────────────── */

  const isPlainKey = (key) => /^[A-Za-z_$][\w$]*$/.test(key);

  function show(value, room = 160) {
    const inside = [];
    const list = (items, total, open, close, write) => {
      const parts = [];
      let count = 0;
      for (const item of items) {
        if (count === 24) break;
        parts.push(write(item));
        count++;
      }
      if (total > count) parts.push('…');
      return parts.length ? open + parts.join(', ') + close : (open + close).replace(/\s+/g, '');
    };
    const write = (v) => {
      if (typeof v === 'string') return stringify(v);
      if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
      if (typeof v === 'bigint') return v + 'n';
      if (typeof v === 'symbol') return String(v.toString());
      if (typeof v === 'function') return /^class\b/.test(Function.prototype.toString.call(v)) ? 'class ' + v.name : v.name ? v.name + '()' : 'a function';
      if (v === null || typeof v !== 'object') return String(v);
      if (inside.includes(v)) return '(itself)';
      if (inside.length > 5) return '…';
      inside.push(v);
      try {
        if (isArray(v)) return list(v, v.length, '[', ']', write);
        if (v instanceof RealMap) return list(v, v.size, 'Map { ', ' }', ([k, x]) => write(k) + ' → ' + write(x)).replace(/^Map\{\}$/, 'Map {}');
        if (v instanceof RealSet) return list(v, v.size, 'Set { ', ' }', write).replace(/^Set\{\}$/, 'Set {}');
        if (v instanceof RealDate) return 'Date ' + (isNaN(v) ? '(invalid)' : v.toISOString().replace('.000Z', 'Z'));
        if (v instanceof RealRegExp) return String(v);
        if (v instanceof RealPromise) return 'a promise';
        if (v instanceof RealError) return v.name + ': ' + v.message;
        const proto = getPrototypeOf(v);
        const kind = proto && proto !== Object.prototype && proto.constructor && proto.constructor.name;
        const keys = keysOf(v);
        const body = list(keys, keys.length, '{ ', ' }', (k) => (isPlainKey(k) ? k : stringify(k)) + ': ' + write(v[k]));
        return kind ? kind + ' ' + body : body;
      } finally {
        inside.pop();
      }
    };
    let text;
    try { text = write(value); } catch { text = '?'; }
    return text.length > room ? text.slice(0, room - 1) + '…' : text;
  }

  /* ── Probes ─────────────────────────────────────────────────────── */

  class Stop extends RealError {}
  function stop(why) {
    stopped ??= why;
    throw new Stop(why);
  }

  function changes(call, vars) {
    if (!vars) return undefined;
    const { seen } = calls[call];
    let delta;
    for (const name in vars) {
      let value;
      try { value = vars[name](); } catch { continue; }
      if (typeof value === 'function') continue;
      const text = show(value);
      if (seen.get(name) === text) continue;
      seen.set(name, text);
      (delta ??= {})[name] = text;
    }
    return delta;
  }

  function record(kind, call, at, vars, value) {
    if (stopped) throw new Stop(stopped);
    if (++probes > MAX_PROBES) stop('It never finishes: it was still going after ' + MAX_PROBES.toLocaleString('en') + ' steps');
    current = call;
    line = at;
    if (steps.length >= MAX_STEPS) { truncated = true; return; }
    const step = { kind, line: at, call };
    const delta = changes(call, vars);
    if (delta) step.vars = delta;
    if (value !== undefined) step.value = value;
    steps.push(step);
  }

  /** Whose code goes on when a call ends or waits. Once it has waited, that code has gone on already. */
  const callerOf = (call) => (calls[call].hasWaited ? 0 : calls[call].by);

  const probe = {
    enter(at, name, vars) {
      const depth = calls[current].depth + 1;
      if (depth > MAX_DEPTH) stop('It never finishes: it keeps calling itself');
      calls.push({ name, depth, seen: new RealMap(), from: current, by: running });
      const call = calls.length - 1;
      running = call;
      record('enter', call, at, vars);
      return call;
    },
    leave(call) {
      current = calls[call].from ?? 0;
      running = callerOf(call);
      // A small function in it can still run later on
      calls[call].line = calls[call].part = 0;
    },
    /** Gives back the call, so that it can go in front of another probe */
    start(call, at, to, isPart) {
      const own = calls[call];
      // In 'if (…) return x;' it's still the same line that runs
      if (at !== own.line && at !== own.part && !truncated) starts.push({ line: at, to, call, step: steps.length, isPart });
      own.part = isPart ? at : 0;
      if (isPart) return call;
      own.line = at;
      return (running = call);
    },
    line(call, at, vars) { record('line', call, at, vars); },
    each(call, at, vars) { record('each', call, at, vars); },
    check(call, at, value, vars) { record('check', call, at, vars, value ? 'true' : 'false'); return value; },
    pick(call, at, value, vars) { record('check', call, at, vars, show(value)); return value; },
    ret(call, at, value, vars) { record('return', call, at, vars, show(value)); return value; },
    raise(call, at, error, vars) { record('throw', call, at, vars, show(error)); return error; },
    wait(call, at, value, isPart) {
      record('wait', call, at);
      // One in a small function doesn't stop the code around it
      if (!isPart) { running = callerOf(call); calls[call].hasWaited = true; }
      return value;
    },
    /** It's done waiting, and the rest of the line can call something */
    back(call, value) { running = call; return value; },
    callback(from, at, name, value, vars) {
      const depth = calls[from].depth + 1;
      calls.push({ name, depth, seen: new RealMap(), from, by: from });
      record('callback', calls.length - 1, at, vars, show(value));
      current = from;
      return value;
    },
  };

  /* ── The world outside ──────────────────────────────────────────── */

  const START = RealDate.UTC(2026, 0, 1, 9);
  let now = 0, nextTimer = 1, order = 0;
  const timers = new RealMap();
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });

  define('Date', class Date extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(START + now); }
    static now() { return START + now; }
  });
  define('performance', { now: () => now });
  let seed = 7;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const start = (repeat) => (run, ms = 0, ...args) => {
    const id = nextTimer++;
    const wait = Math.max(repeat ? 1 : 0, Number(ms) || 0);
    timers.set(id, { at: now + wait, order: order++, run: () => run(...args), every: repeat ? wait : null });
    return id;
  };
  const clear = (id) => { timers.delete(id); };
  define('setTimeout', start(false));
  define('setInterval', start(true));
  define('setImmediate', (run, ...args) => start(false)(run, 0, ...args));
  define('clearTimeout', clear);
  define('clearInterval', clear);
  define('clearImmediate', clear);
  define('queueMicrotask', (run) => { RealPromise.resolve().then(run); });
  define('structuredClone', function structuredClone(value, seen = new RealMap()) {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof RealDate) return new Date(value.getTime());
    const copy = isArray(value) ? [] : value instanceof RealMap ? new RealMap() : value instanceof RealSet ? new RealSet() : {};
    seen.set(value, copy);
    if (value instanceof RealMap) for (const [k, v] of value) copy.set(structuredClone(k, seen), structuredClone(v, seen));
    else if (value instanceof RealSet) for (const v of value) copy.add(structuredClone(v, seen));
    else for (const key of keysOf(value)) copy[key] = structuredClone(value[key], seen);
    return copy;
  });
  const log = (...args) => record('log', current, line, undefined, args.map((a) => (typeof a === 'string' ? a : show(a))).join(' '));
  define('console', { log, info: log, warn: log, error: log, debug: log });

  /* ── Called from outside the sandbox ────────────────────────────── */

  let outcome = null;
  const fail = (error) => {
    outcome ??= stopped
      ? { kind: 'stopped', text: stopped }
      : { kind: 'error', text: show(error, 200) };
  };

  const host = {
    /** Keeps what the call came to. A promise counts once it settles. */
    settle(value) {
      if (value instanceof RealPromise) value.then(host.keep, fail);
      else host.keep(value);
    },
    keep(value) { outcome ??= { kind: 'value', text: show(value, 200) }; },
    fail,
    /** Runs the next timer. False if there are none, or if the call has already come to something. */
    tick() {
      if (stopped || !timers.size) return false;
      if (outcome && [...timers.values()].every((t) => t.every !== null)) return false;
      const [id, timer] = [...timers].sort(([, a], [, b]) => a.at - b.at || a.order - b.order)[0];
      const passed = timer.at - now;
      now = timer.at;
      if (timer.every === null) timers.delete(id);
      else timer.at += timer.every;
      if (passed > 0) record('time', 0, line, undefined, String(passed));
      current = running = 0;
      timer.run();
      return true;
    },
    finish() {
      if (stopped) outcome = { kind: 'stopped', text: stopped };
      return stringify({
        steps,
        calls: calls.map(({ name, depth }) => ({ name, depth })),
        outcome: outcome ?? { kind: 'stopped', text: 'It never finishes: it is waiting for something that never comes' },
        truncated,
        ...(starts.length && { starts, callers: calls.map((call) => call.by) }),
      });
    },
  };

  define('__probe', probe);
  define('__host', host);
})();
`;
