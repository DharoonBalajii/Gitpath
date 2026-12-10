// POST /api/mobile/auth/device — start GitHub's device flow.
// The app shows `userCode`, the user enters it at `verificationUri`, and the app then
// polls /api/mobile/auth/device/poll with `deviceCode`.
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/utils/rate-limit';
import { clientIp, fail, githubClientId, GITHUB_SCOPE } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const clientId = githubClientId();
  if (!clientId) return fail('GitHub login is not configured on the server.', 503, 'LOGIN_NOT_CONFIGURED');

  if (!rateLimit(`device:${clientIp(req)}`, 10, 10 * 60 * 1000).success) {
    return fail('Too many sign-in attempts. Try again in a few minutes.', 429, 'RATE_LIMITED');
  }

  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, scope: GITHUB_SCOPE }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.device_code !== 'string') {
    console.error('[mobile/device] GitHub error', res.status, data.error);
    const hint = data.error === 'device_flow_disabled' ? ' Enable Device Flow in the GitHub OAuth App settings.' : '';
    return fail(`GitHub did not start sign-in.${hint}`, 502, String(data.error ?? 'GITHUB_ERROR'));
  }

  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      deviceCode: data.device_code,
      userCode: data.user_code,
      verificationUri: data.verification_uri,
      expiresIn: data.expires_in,
      interval: data.interval,
    },
  });
}
