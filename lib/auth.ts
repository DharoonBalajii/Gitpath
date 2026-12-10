import NextAuth, { type Session } from 'next-auth';
import { headers } from 'next/headers';
import GitHub from 'next-auth/providers/github';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { db } from './db/client';
import { encrypt } from './crypto/encryption';

const nextAuth = NextAuth({
  adapter: PrismaAdapter(db),
  providers: [
    GitHub({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      authorization: {
        params: {
          // Request repo read access for private repos (optional)
          scope: 'read:user user:email repo',
        },
      },
    }),
  ],
  callbacks: {
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        // Attach GitHub username to session
        const dbUser = await db.user.findUnique({
          where: { id: user.id },
          select: { githubUsername: true, xp: true, level: true, streak: true },
        });
        if (dbUser) {
          (session.user as typeof session.user & {
            githubUsername: string | null;
            xp: number;
            level: number;
            streak: number;
          }).githubUsername = dbUser.githubUsername;
          (session.user as typeof session.user & { xp: number }).xp = dbUser.xp;
          (session.user as typeof session.user & { level: number }).level = dbUser.level;
          (session.user as typeof session.user & { streak: number }).streak = dbUser.streak;
        }
      }
      return session;
    },
    async signIn({ account, profile }) {
      // Store GitHub username and OAuth token on first sign-in
      if (account?.provider === 'github' && profile) {
        const githubProfile = profile as { login?: string; id?: number };
        await db.user.updateMany({
          where: {
            accounts: {
              some: {
                provider: 'github',
                providerAccountId: String(githubProfile.id ?? ''),
              },
            },
          },
          data: {
            githubUsername: githubProfile.login,
            githubId: String(githubProfile.id ?? ''),
            githubToken: encrypt(account.access_token ?? null),
          },
        });
      }
      return true;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: { strategy: 'database' },
});

export const { handlers, signIn, signOut } = nextAuth;

/**
 * Resolve the current user's session.
 *
 * Browsers use the Auth.js session cookie. Native clients (the Flutter app) send the
 * same database session token as `Authorization: Bearer <token>`; it is issued by
 * /api/mobile/auth/device/poll and lives in the same `Session` table, so every API
 * route that calls auth() works for both without changes.
 */
export async function auth(): Promise<Session | null> {
  const bearer = await bearerSession();
  if (bearer) return bearer;
  return nextAuth.auth();
}

export function bearerToken(authorization: string | null | undefined): string | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice(7).trim();
  return token.length >= 32 && token.length <= 128 ? token : null;
}

async function bearerSession(): Promise<Session | null> {
  let token: string | null = null;
  try {
    token = bearerToken((await headers()).get('authorization'));
  } catch {
    return null; // called outside a request scope
  }
  if (!token) return null;

  const row = await db.session.findUnique({
    where: { sessionToken: token },
    select: {
      expires: true,
      user: {
        select: {
          id: true, name: true, email: true, image: true,
          githubUsername: true, xp: true, level: true, streak: true,
        },
      },
    },
  });
  if (!row || row.expires < new Date()) return null;

  const { user } = row;
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      githubUsername: user.githubUsername,
      xp: user.xp,
      level: user.level,
      streak: user.streak,
    } as Session['user'],
    expires: row.expires.toISOString(),
  };
}
