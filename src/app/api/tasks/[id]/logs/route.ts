/**
 * GET /api/tasks/:id/logs - Returns task_logs for a native task
 * POST /api/tasks/:id/logs - Create a new log entry (comment)
 */

import { NextRequest, NextResponse } from 'next/server';
import { nanoid } from 'nanoid';
import { db } from '@/db';
import { taskLogs } from '@/db/schema';
import { asc, eq } from 'drizzle-orm';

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
      .orderBy(asc(taskLogs.at))
      .limit(limit);

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('Error fetching task logs:', error);
    return NextResponse.json({ error: 'Failed to fetch task logs' }, { status: 500 });
  }
}

interface PostLogBody {
  message: string;
  authorType: 'user' | 'agent';
  authorId: string;
  authorName: string;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: taskId } = await params;
    const body = (await request.json()) as PostLogBody;

    // Validate required fields
    if (!body.message?.trim()) {
      return NextResponse.json({ error: 'message is required' }, { status: 400 });
    }
    if (!body.authorType || !['user', 'agent'].includes(body.authorType)) {
      return NextResponse.json({ error: 'authorType must be "user" or "agent"' }, { status: 400 });
    }
    if (!body.authorName?.trim()) {
      return NextResponse.json({ error: 'authorName is required' }, { status: 400 });
    }

    const logId = nanoid();
    const agentJson = JSON.stringify({
      id: body.authorId || null,
      name: body.authorName,
      type: body.authorType,
    });

    await db.insert(taskLogs).values({
      id: logId,
      taskId,
      type: 'comment',
      agent: agentJson,
      message: body.message.trim(),
      at: new Date(),
      payload: '{}',
    });

    // Fetch the created log
    const [created] = await db
      .select()
      .from(taskLogs)
      .where(eq(taskLogs.id, logId))
      .limit(1);

    return NextResponse.json({ log: created }, { status: 201 });
  } catch (error) {
    console.error('Error creating task log:', error);
    return NextResponse.json({ error: 'Failed to create task log' }, { status: 500 });
  }
}
