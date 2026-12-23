// GET /api/cron/delete-accounts → delete every account whose 30 days' notice is over
//
// For the daily scheduler only. It has to send `Authorization: Bearer <CRON_SECRET>`,
// and without a secret in the environment nobody can run this.

import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { deleteDueAccounts } from '../../../../lib/account/deletion';
import { logger } from '../../../../lib/logger';

export const dynamic = 'force-dynamic';

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    logger.error('[account-deletion] CRON_SECRET is not set, so scheduled deletions are not happening');
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  }

  // Compared as hashes because timingSafeEqual needs two values of the same length
  const given = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await deleteDueAccounts();
  // An error status when any account failed, so the scheduler shows the run as failed
  return NextResponse.json(result, { status: result.failed > 0 ? 500 : 200 });
}
