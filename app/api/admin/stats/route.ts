// GET /api/admin/stats — the numbers on the admin dashboard, for the signed-in admin only

import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/admin/auth';
import { readStats } from '@/lib/admin/stats';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  }
  return NextResponse.json(await readStats());
}
