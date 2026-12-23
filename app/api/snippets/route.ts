// POST /api/snippets — makes lessons from code that someone pastes in. Only they can see them.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { aiProvider } from '@/lib/ai';
import { auth } from '@/lib/auth';
import { addSnippet, type Place } from '@/lib/course/snippets';
import { MAX_PASTED_LINES, readPasted, takeOutCode } from '@/lib/logic/code/pasted';
import type { APIResponse } from '@/lib/types/index';
import { rateLimit } from '@/lib/utils/rate-limit';
import { MAX_SNIPPET_LENGTH, SNIPPET_LANGUAGES } from '@/lib/utils/snippet';

const bodySchema = z.object({
  code: z.string().max(MAX_SNIPPET_LENGTH),
  /** Null to find out from the code */
  language: z.enum(SNIPPET_LANGUAGES.map((l) => l.id) as [string, ...string[]]).nullable(),
});

const REASONS = {
  unreadable: 'We can’t read this as code. It has to be JavaScript, TypeScript, Python, Java or Go.',
  'too-long': `Every function in here is longer than ${MAX_PASTED_LINES} lines, which is too much for one lesson. Paste just the part that puzzles you.`,
  unknown: 'We don’t recognize a common idea in this code, and there’s no AI connected here that could explain it.',
};

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json<APIResponse>({ success: false, error: `Paste up to ${MAX_SNIPPET_LENGTH.toLocaleString('en')} characters of code.` }, { status: 422 });
  }
  if (!rateLimit(`snippet:${userId}`, 15, 60 * 60_000).success) {
    return NextResponse.json<APIResponse>({ success: false, error: 'That’s a lot of code for one hour. Try again later.', code: 'RATE_LIMITED' }, { status: 429 });
  }

  // Windows ends lines with two characters, which would throw off what is found on which line
  const code = takeOutCode(body.data.code.replaceAll('\r\n', '\n').replaceAll('\0', '').replaceAll('\t', '    '));
  const chosen = SNIPPET_LANGUAGES.find((l) => l.id === body.data.language);
  const pasted = await readPasted(code, chosen?.id ?? null);
  if (!pasted.ok) {
    const isWrongLanguage = pasted.reason === 'unreadable' && chosen;
    const error = isWrongLanguage ? `We can’t read this as ${chosen.name}. Is it another language?` : REASONS[pasted.reason];
    return NextResponse.json<APIResponse>({ success: false, error }, { status: 422 });
  }

  const targets = aiProvider() ? pasted.targets : pasted.targets.filter((t) => t.patterns.length > 0);
  if (!targets.length) return NextResponse.json<APIResponse>({ success: false, error: REASONS.unknown }, { status: 422 });

  const place = await addSnippet(userId, code, targets);
  return NextResponse.json<APIResponse<Place>>({ success: true, data: place }, { status: 201 });
}
