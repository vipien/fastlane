/**
 * GET /api/tasks/:id/logs
 * 
 * Returns task_logs for a native task.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { taskLogs } from '@/db/schema';
import { desc, eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '200', 10) || 200, 500);

    const logs = await db
      .select()
      .from(taskLogs)
      .where(eq(taskLogs.taskId, id))
      .orderBy(desc(taskLogs.at))
      .limit(limit);

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('Error fetching task logs:', error);
    return NextResponse.json({ error: 'Failed to fetch task logs' }, { status: 500 });
  }
}
