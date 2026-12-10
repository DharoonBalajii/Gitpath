// GET /api/mobile/github/repos — the signed-in user's own GitHub repos (via their device-flow token).
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db/client';
import { decrypt } from '@/lib/crypto/encryption';
import { fail } from '@/lib/mobile/session';
import type { APIResponse } from '@/lib/types/index';

export const dynamic = 'force-dynamic';

interface GitHubRepo {
  id: number; name: string; full_name: string; description: string | null; language: string | null;
  stargazers_count: number; private: boolean; fork: boolean; html_url: string; updated_at: string;
  owner: { login: string; avatar_url: string };
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail('Unauthorized', 401);

  const user = await db.user.findUnique({ where: { id: userId }, select: { githubToken: true } });
  const token = decrypt(user?.githubToken);
  if (!token) return fail('Sign in with GitHub again to list your repositories.', 400, 'NO_GITHUB_TOKEN');

  const res = await fetch(
    'https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member',
    {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      cache: 'no-store',
    },
  );
  if (res.status === 401) return fail('Your GitHub sign-in expired. Sign out and back in.', 401, 'GITHUB_TOKEN_EXPIRED');
  if (!res.ok) return fail(`GitHub API error (${res.status}).`, 502, 'GITHUB_API_ERROR');

  const repos = (await res.json()) as GitHubRepo[];
  return NextResponse.json<APIResponse>({
    success: true,
    data: {
      items: repos.map((r) => ({
        id: r.id, name: r.name, fullName: r.full_name, owner: r.owner.login, ownerAvatar: r.owner.avatar_url,
        description: r.description, language: r.language, stars: r.stargazers_count, isPrivate: r.private,
        isFork: r.fork, url: r.html_url, updatedAt: r.updated_at,
      })),
    },
  });
}
