import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tasks as tasksTable, taskLogs } from '@/db/schema';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// Singleton source ID for native tasks
const APP_TASKS_SOURCE_ID = 'app_tasks';

// GET /api/tasks - List all native tasks (optional filters)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');
    const isCompleteParam = searchParams.get('isComplete');

    const conditions = [];

    if (agentId !== null && agentId !== '') {
      conditions.push(eq(tasksTable.agentId, agentId));
    }

    if (isCompleteParam !== null && isCompleteParam !== '') {
      const parsed = isCompleteParam === '1' || isCompleteParam === 'true';
      conditions.push(eq(tasksTable.isComplete, parsed));
    }

    const tasks = conditions.length
      ? await db.select().from(tasksTable).where(and(...conditions))
      : await db.select().from(tasksTable);

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error('Error fetching native tasks:', error);
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 });
  }
}

// POST /api/tasks - Create a new native task
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      title,
      description,
      state = 'backlog',
      scheduledDate,
      scheduledTime,
      rrule,
      agentId,
    } = body;

    // Validate required fields
    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json(
        { error: 'Title is required' },
        { status: 400 }
      );
    }

    // Validate state
    const validStates = ['backlog', 'next', 'scheduled'];
    if (!validStates.includes(state)) {
      return NextResponse.json(
        { error: `Invalid state. Must be one of: ${validStates.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate scheduled date for scheduled tasks
    if (state === 'scheduled' && !scheduledDate) {
      return NextResponse.json(
        { error: 'scheduledDate is required for scheduled tasks' },
        { status: 400 }
      );
    }

    // Generate unique ID
    const taskId = `${APP_TASKS_SOURCE_ID}:${nanoid(10)}`;

    const now = new Date();

    // Create the task
    await db.insert(tasksTable).values({
      id: taskId,
      title: title.trim(),
      description: description?.trim() || null,
      state,
      scheduledDate: state === 'scheduled' ? scheduledDate : null,
      scheduledTime: state === 'scheduled' ? scheduledTime || null : null,
      rrule: state === 'scheduled' && rrule ? rrule : null,
      isRecurring: state === 'scheduled' && rrule ? true : false,
      isComplete: false,

      // Multi-agent
      agentId: typeof agentId === 'string' && agentId.trim() ? agentId.trim() : null,
      startedAt:
        typeof agentId === 'string' && agentId.trim() ? now : null,
      failedAt: null,
      lastError: null,
    });

    // Audit logs
    const agentJson =
      typeof agentId === 'string' && agentId.trim()
        ? JSON.stringify({ id: agentId.trim(), name: agentId.trim(), sessionKey: `agent:${agentId.trim()}:main` })
        : null;

    await db.insert(taskLogs).values({
      id: nanoid(12),
      taskId,
      type: 'created',
      agent: agentJson,
      at: now,
      message: 'Task created',
      payload: '{}',
    });

    if (agentJson) {
      await db.insert(taskLogs).values({
        id: nanoid(12),
        taskId,
        type: 'assigned',
        agent: agentJson,
        at: now,
        message: `Assigned to ${agentId.trim()}`,
        payload: '{}',
      });
    }

    // Fetch and return the created task
    const [newTask] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .limit(1);

    return NextResponse.json({ task: newTask }, { status: 201 });
  } catch (error) {
    console.error('Error creating native task:', error);
    return NextResponse.json(
      { error: 'Failed to create task' },
      { status: 500 }
    );
  }
}
