// POST /api/mobile/auth/device/poll { deviceCode }
// → { status: 'pending' | 'slow_down' }  while the user hasn't approved yet
// → { status: 'authorized', token, expires, user }  once they have
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit } from '@/lib/utils/rate-limit';
import { clientIp, fail, githubClientId, signInWithGitHubToken } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ deviceCode: z.string().min(10).max(200) });

export async function POST(req: Request) {
  const clientId = githubClientId();
  if (!clientId) return fail('GitHub login is not configured on the server.', 503, 'LOGIN_NOT_CONFIGURED');

  if (!rateLimit(`device-poll:${clientIp(req)}`, 120, 10 * 60 * 1000).success) {
    return NextResponse.json<APIResponse>({ success: true, data: { status: 'slow_down' } });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('deviceCode is required', 422);

  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      device_code: parsed.data.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, string | undefined>;

  if (data.access_token) {
    try {
      const session = await signInWithGitHubToken(data.access_token, data.scope ?? null);
      return NextResponse.json<APIResponse>({ success: true, data: { status: 'authorized', ...session } });
    } catch (err) {
      console.error('[mobile/device/poll] sign-in failed', err);
      return fail('Signed in with GitHub, but Gitpath could not create your account. Try again.', 500);
    }
  }

  switch (data.error) {
    case 'authorization_pending':
      return NextResponse.json<APIResponse>({ success: true, data: { status: 'pending' } });
    case 'slow_down':
      return NextResponse.json<APIResponse>({ success: true, data: { status: 'slow_down' } });
    case 'expired_token':
      return fail('The code expired. Start sign-in again.', 410, 'EXPIRED');
    case 'access_denied':
      return fail('Sign-in was cancelled on GitHub.', 403, 'DENIED');
    default:
      console.error('[mobile/device/poll] GitHub error', res.status, data.error);
      return fail('GitHub sign-in failed. Try again.', 502, data.error ?? 'GITHUB_ERROR');
  }
}
