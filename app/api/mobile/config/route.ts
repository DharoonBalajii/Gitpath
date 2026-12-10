// GET /api/mobile/config — public bootstrap info for the mobile app.
import { NextResponse } from 'next/server';
import { githubClientId } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      apiVersion: 1,
      minAppVersion: '1.0.0',
      githubLoginEnabled: Boolean(githubClientId()),
      aiEnabled: Boolean(process.env.AI_API_KEY_1 || process.env.OPENROUTER_API_KEY || process.env.DEEPSEEK_API_KEY),
    },
  });
}
