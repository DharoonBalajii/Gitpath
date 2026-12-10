// Session helpers for native (Flutter) clients.
// Mobile sessions are ordinary Auth.js database sessions; the token is returned in
// the JSON body instead of a cookie and sent back as `Authorization: Bearer <token>`.

import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { encrypt } from '@/lib/crypto/encryption';
import type { APIResponse } from '@/lib/types/index';

export const MOBILE_SESSION_DAYS = 90;
export const GITHUB_SCOPE = 'read:user user:email repo';

export function githubClientId(): string | null {
  return process.env.GITHUB_DEVICE_CLIENT_ID || process.env.GITHUB_CLIENT_ID || null;
}

export function fail(error: string, status: number, code?: string) {
  return NextResponse.json<APIResponse>({ success: false, error, ...(code ? { code } : {}) }, { status });
}

export function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string;
}

async function gh<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'gitpath-api' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`GitHub ${path} returned ${res.status}`);
  return (await res.json()) as T;
}

/** Find-or-create the user for a GitHub access token, then issue a session token. */
export async function signInWithGitHubToken(accessToken: string, scope: string | null) {
  const profile = await gh<GitHubUser>('/user', accessToken);
  let email = profile.email;
  if (!email) {
    try {
      const emails = await gh<{ email: string; primary: boolean; verified: boolean }[]>('/user/emails', accessToken);
      email = emails.find((e) => e.primary && e.verified)?.email ?? null;
    } catch {
      /* email scope not granted — fine */
    }
  }

  const providerAccountId = String(profile.id);
  const account = await db.account.findUnique({
    where: { provider_providerAccountId: { provider: 'github', providerAccountId } },
    select: { userId: true },
  });

  // Same lookup order Auth.js would use: linked account → GitHub id → verified email.
  let userId = account?.userId;
  if (!userId) {
    const existing = await db.user.findFirst({
      where: { OR: [{ githubId: providerAccountId }, ...(email ? [{ email }] : [])] },
      select: { id: true },
    });
    userId = existing?.id;
  }

  const profileData = {
    name: profile.name ?? profile.login,
    image: profile.avatar_url,
    githubId: providerAccountId,
    githubUsername: profile.login,
    githubToken: encrypt(accessToken),
    lastActiveAt: new Date(),
  };

  const user = userId
    ? await db.user.update({ where: { id: userId }, data: profileData })
    : await db.user.create({ data: { ...profileData, email } });

  await db.account.upsert({
    where: { provider_providerAccountId: { provider: 'github', providerAccountId } },
    create: {
      userId: user.id, type: 'oauth', provider: 'github', providerAccountId,
      access_token: accessToken, token_type: 'bearer', scope,
    },
    update: { access_token: accessToken, scope },
  });

  const sessionToken = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + MOBILE_SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.session.create({ data: { sessionToken, userId: user.id, expires } });

  return {
    token: sessionToken,
    expires: expires.toISOString(),
    user: {
      id: user.id, name: user.name, image: user.image, githubUsername: user.githubUsername,
      xp: user.xp, level: user.level, streak: user.streak,
    },
  };
}
