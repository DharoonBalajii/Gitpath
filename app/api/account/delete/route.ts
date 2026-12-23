// Account deletion API
//
// POST  /api/account/delete          → schedule deletion 30 days from now
// DELETE /api/account/delete         → delete the account immediately
// POST  /api/account/delete?cancel=1 → cancel a pending scheduled deletion

import { NextRequest, NextResponse } from 'next/server';
import { deleteAccount, DELETION_GRACE_DAYS } from '@/lib/account/deletion';
import { auth, signOut } from '@/lib/auth';
import { db } from '@/lib/db/client';

export const dynamic = 'force-dynamic';

// POST — schedule deletion (sets deletionRequestedAt, user has 30 days to cancel;
// the daily job in /api/cron/delete-accounts then deletes the account)
// POST ?cancel=1 — cancel a pending deletion
export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cancel = request.nextUrl.searchParams.get('cancel') === '1';

  if (cancel) {
    await db.user.update({
      where: { id: session.user.id },
      data: { deletionRequestedAt: null },
    });
    return NextResponse.json({ cancelled: true });
  }

  // Schedule deletion — 30-day grace period
  const scheduledFor = new Date();
  scheduledFor.setDate(scheduledFor.getDate() + DELETION_GRACE_DAYS);

  await db.user.update({
    where: { id: session.user.id },
    data: { deletionRequestedAt: new Date() },
  });

  return NextResponse.json({
    scheduled: true,
    deletionDate: scheduledFor.toISOString(),
    message: `Your account is scheduled for deletion on ${scheduledFor.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. You can cancel this at any time before that date.`,
  });
}

// DELETE — wipe the account immediately (no grace period)
export async function DELETE(): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await deleteAccount(session.user.id);

  // Clear the auth session cookie by signing out
  // signOut() redirects, so we handle this on the client after the API returns
  return NextResponse.json({ deleted: true });
}
