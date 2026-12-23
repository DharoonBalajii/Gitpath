// DELETE /api/snippets/[id] — deletes pasted code and the lessons about it.

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { deleteSnippet } from '@/lib/course/snippets';
import type { APIResponse } from '@/lib/types/index';

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await deleteSnippet(session.user.id, (await params).id))) {
    return NextResponse.json<APIResponse>({ success: false, error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json<APIResponse>({ success: true });
}
