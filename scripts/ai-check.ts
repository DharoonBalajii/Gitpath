/**
 * Has AI write two real lessons and answer one question, to see that the connection works, what
 * comes out, and what it costs. Run it with: pnpm ai:check
 *
 * The answers aren't saved for the app. What they cost counts toward its spending limits.
 */

import '../lib/load-env';

import { AIError, aiProvider, streamChat } from '../lib/ai';
import { claudeCost, dollars } from '../lib/ai/pricing';
import { db } from '../lib/db/client';
import { writeLogicLesson } from '../lib/lessons/logic';
import { TUTOR } from '../lib/lessons/prompts';
import { startContent } from '../lib/course/create';
import { readPasted } from '../lib/logic/code/pasted';
import { patternById } from '../lib/logic/patterns/catalogue';

const MERGE = `function mergeMeetings(meetings) {
  const sorted = [...meetings].sort((a, b) => a.start - b.start);
  const merged = [];
  for (const meeting of sorted) {
    const last = merged[merged.length - 1];
    if (last && meeting.start <= last.end) {
      last.end = Math.max(last.end, meeting.end);
    } else {
      merged.push({ ...meeting });
    }
  }
  return merged;
}`;

const RETRY = `def fetch_with_retry(url, attempts=3):
    delay = 1
    for attempt in range(attempts):
        try:
            response = requests.get(url, timeout=5)
            response.raise_for_status()
            return response.json()
        except requests.RequestException:
            if attempt == attempts - 1:
                raise
            time.sleep(delay)
            delay *= 2`;

const started = new Date();

async function main() {
  const provider = aiProvider();
  if (!provider) throw new AIError('off', 'No AI is set up.');
  console.log(`Asking ${provider.label}: ${provider.model}`);

  for (const code of [MERGE, RETRY]) await tryLesson(code);
  await tryTutor();
  await report();
}

async function tryLesson(code: string) {
  const pasted = await readPasted(code, null);
  if (!pasted.ok) throw new Error('The example can’t be read.');
  const target = pasted.targets[0]!;
  const { title, summary, patterns, logic, quizzes } = await writeLogicLesson(startContent(target, code), {
    project: 'an example',
    userId: null,
    // Or a second run would only get the answers of the first
    shareable: false,
    difficulty: 'BEGINNER',
  });
  const byAI = quizzes.filter((q) => q.type === 'WHY');
  const { demo, steps } = logic!;

  console.log(`\n${target.name}\n${'─'.repeat(target.name.length)}`);
  console.log(`${title}\n${summary}`);
  console.log(`Main idea:  ${patterns[0] ? patternById(patterns[0]).name : 'none'} (recognized without AI: ${target.patterns.map((p) => patternById(p.id).name).join(', ') || 'none'})`);
  console.log(`Explained:  ${steps.length} parts`);
  console.log(`Example:    ${demo?.origin === 'own' ? 'the code itself' : demo?.origin === 'rewrite' ? 'a small version of it' : 'from the library, because the one by AI didn’t work'}`);
  for (const { call, trace } of demo?.run.samples ?? []) {
    console.log(`            ${call} → ${trace.outcome.kind === 'value' ? trace.outcome.text : trace.outcome.kind}`);
  }
  console.log(`Questions:  ${quizzes.length - byAI.length} from running it, ${byAI.length} by AI`);
  for (const { question, correctAnswer } of byAI) console.log(`            ${question}\n            → ${correctAnswer}`);
}

async function tryTutor() {
  const question = 'Why does it sort first?';
  console.log(`\nTutor\n─────\n${question}\n`);
  const answer = streamChat({ task: 'tutor', userId: null, instructions: TUTOR, background: `The open lesson is about this code:\n${MERGE}`, messages: [{ role: 'user', content: question }] });
  for await (const piece of answer) process.stdout.write(piece);
  console.log();
}

async function report() {
  const calls = await db.aIUsage.findMany({ where: { createdAt: { gte: started }, userId: null }, orderBy: { createdAt: 'asc' } });
  const rows = calls.map((c) => {
    const cached = c.cacheReadTokens ? `, ${c.cacheReadTokens} of them from the cache` : '';
    const sent = c.inputTokens + c.cacheWriteTokens + c.cacheReadTokens;
    return [c.task, dollars(c.costMicros), `${sent} tokens in${cached}, ${c.outputTokens} out`];
  });
  console.log('\nWhat it cost\n────────────');
  for (const [task, cost, tokens] of rows) console.log(`${task!.padEnd(14)} ${cost}   ${tokens}`);
  console.log(`${'Together'.padEnd(14)} ${dollars(calls.reduce((sum, c) => sum + c.costMicros, 0))} in ${Math.round((Date.now() - started.getTime()) / 1000)} seconds`);

  const { model } = aiProvider()!;
  if (!model.startsWith('claude')) console.log('The app doesn’t know the prices of this provider, so it counts them as nothing.');
  // The fallback price, which is on the high side
  else if (claudeCost(model, { input: 1_000_000, cacheWrite: 0, cacheRead: 0, output: 0 }) >= 10_000_000) {
    console.log(`The price of ${model} isn’t in lib/ai/pricing.ts, so this is a guess, and rather too high.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(`\nThat didn’t work: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof AIError && error.problem === 'off') {
      console.error('Put a key into ANTHROPIC_API_KEY in .env. Or sign in with `ant auth login` and set AI_PROVIDER="claude".');
    }
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
