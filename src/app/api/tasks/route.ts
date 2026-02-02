import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tasks as tasksTable, taskLogs } from '@/db/schema';
import { and, eq, isNull, isNotNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { withDerivedStates, withDerivedState } from '@/lib/task-state';

export const dynamic = 'force-dynamic';

// Singleton source ID for native tasks
const APP_TASKS_SOURCE_ID = 'app_tasks';

// GET /api/tasks - List all native tasks (optional filters)
// Examples:
//   GET /api/tasks?assigned=false
//   GET /api/tasks?taskType=event&state=scheduled
//   GET /api/tasks?agentId=neo&state=assigned
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');
    const assignedParam = searchParams.get('assigned');
    const taskTypeParam = searchParams.get('taskType');
    const stateParam = searchParams.get('state');
    const sourceParam = searchParams.get('source');
    const isCompleteParam = searchParams.get('isComplete');

    const conditions = [];

    const parseBoolean = (value: string | null): boolean | null => {
      if (value === null || value === '') return null;
      if (value === '1' || value === 'true') return true;
      if (value === '0' || value === 'false') return false;
      return null;
    };

    if (agentId !== null && agentId !== '') {
      conditions.push(eq(tasksTable.agentId, agentId));
    }

    if (assignedParam !== null && assignedParam !== '') {
      const parsedAssigned = parseBoolean(assignedParam);
      if (parsedAssigned === null) {
        return NextResponse.json({ error: 'assigned must be boolean' }, { status: 400 });
      }
      conditions.push(parsedAssigned ? isNotNull(tasksTable.agentId) : isNull(tasksTable.agentId));
    }

    if (taskTypeParam) {
      const validTaskTypes = ['task', 'event'];
      if (!validTaskTypes.includes(taskTypeParam)) {
        return NextResponse.json(
          { error: `Invalid taskType. Must be one of: ${validTaskTypes.join(', ')}` },
          { status: 400 }
        );
      }
      conditions.push(eq(tasksTable.taskType, taskTypeParam));
    }

    if (sourceParam) {
      const validSources = ['app', 'trello', 'slack', 'jira', 'gcal'];
      if (!validSources.includes(sourceParam)) {
        return NextResponse.json(
          { error: `Invalid source. Must be one of: ${validSources.join(', ')}` },
          { status: 400 }
        );
      }
      conditions.push(eq(tasksTable.source, sourceParam));
    }

    let isCompleteFilter: boolean | null = null;
    if (isCompleteParam !== null && isCompleteParam !== '') {
      const parsed = parseBoolean(isCompleteParam);
      if (parsed === null) {
        return NextResponse.json({ error: 'isComplete must be boolean' }, { status: 400 });
      }
      isCompleteFilter = parsed;
      conditions.push(eq(tasksTable.isComplete, parsed));
    }

    if (stateParam) {
      const validStates = ['backlog', 'assigned', 'in_progress', 'scheduled', 'completed', 'failed'];
      if (!validStates.includes(stateParam)) {
        return NextResponse.json(
          { error: `Invalid state. Must be one of: ${validStates.join(', ')}` },
          { status: 400 }
        );
      }

      // Filter by derived state using real fields
      // State derivation priority: completed > failed > in_progress > scheduled > assigned > backlog
      if (stateParam === 'completed') {
        conditions.push(eq(tasksTable.isComplete, true));
      } else if (stateParam === 'failed') {
        conditions.push(isNotNull(tasksTable.failedAt));
        conditions.push(eq(tasksTable.isComplete, false));
      } else if (stateParam === 'in_progress') {
        conditions.push(eq(tasksTable.inProgress, true));
        conditions.push(isNull(tasksTable.failedAt));
        conditions.push(eq(tasksTable.isComplete, false));
      } else if (stateParam === 'scheduled') {
        // scheduledDate + agentId, not in_progress, not failed, not complete
        conditions.push(isNotNull(tasksTable.scheduledDate));
        conditions.push(isNotNull(tasksTable.agentId));
        conditions.push(eq(tasksTable.inProgress, false));
        conditions.push(isNull(tasksTable.failedAt));
        conditions.push(eq(tasksTable.isComplete, false));
      } else if (stateParam === 'assigned') {
        // agentId set, no scheduledDate (or scheduledDate without the combo), not in_progress, not failed, not complete
        conditions.push(isNotNull(tasksTable.agentId));
        conditions.push(isNull(tasksTable.scheduledDate));
        conditions.push(eq(tasksTable.inProgress, false));
        conditions.push(isNull(tasksTable.failedAt));
        conditions.push(eq(tasksTable.isComplete, false));
      } else if (stateParam === 'backlog') {
        // No agentId, not complete, not failed
        conditions.push(isNull(tasksTable.agentId));
        conditions.push(eq(tasksTable.isComplete, false));
        conditions.push(isNull(tasksTable.failedAt));
      }
    }

    const rawTasks = conditions.length
      ? await db.select().from(tasksTable).where(and(...conditions))
      : await db.select().from(tasksTable);

    // Return tasks with derived state (overwrites stored state)
    const tasks = withDerivedStates(rawTasks);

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
      taskType: requestedTaskType,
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

    // Validate task type
    const taskType = requestedTaskType === 'event' ? 'event' : 'task';

    const normalizedAgentId = typeof agentId === 'string' && agentId.trim() ? agentId.trim() : null;

    // Validate scheduled date for events
    if (taskType === 'event' && !scheduledDate) {
      return NextResponse.json(
        { error: 'scheduledDate is required for event tasks' },
        { status: 400 }
      );
    }

    // Ignore scheduled fields for normal tasks
    const finalScheduledDate = taskType === 'event' ? scheduledDate : null;
    const finalScheduledTime = taskType === 'event' ? scheduledTime || null : null;
    const finalRrule = taskType === 'event' ? rrule || null : null;

    // Compute order index for assigned tasks
    let nextOrderIndex: number | null = null;
    if (normalizedAgentId && taskType === 'task') {
      const existing = await db
        .select({ orderIndex: tasksTable.orderIndex })
        .from(tasksTable)
        .where(eq(tasksTable.agentId, normalizedAgentId));
      const maxOrder = existing.reduce((max, t) => Math.max(max, t.orderIndex ?? -1), -1);
      nextOrderIndex = maxOrder + 1;
    }

    // Generate unique ID
    const taskId = `${APP_TASKS_SOURCE_ID}:${nanoid(10)}`;

    const now = new Date();

    // Create the task (state is derived, not stored)
    await db.insert(tasksTable).values({
      id: taskId,
      title: title.trim(),
      description: description?.trim() || null,
      taskType,
      scheduledDate: finalScheduledDate,
      scheduledTime: finalScheduledTime,
      rrule: finalRrule,
      isRecurring: taskType === 'event' && finalRrule ? true : false,
      isComplete: false,

      // Multi-agent
      agentId: normalizedAgentId,
      orderIndex: nextOrderIndex,
      startedAt: normalizedAgentId ? now : null,
      failedAt: null,
      lastError: null,
    });

    // Audit logs
    const agentJson =
      normalizedAgentId
        ? JSON.stringify({ id: normalizedAgentId, name: normalizedAgentId, sessionKey: `agent:${normalizedAgentId}:main` })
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

    if (agentJson && normalizedAgentId) {
      await db.insert(taskLogs).values({
        id: nanoid(12),
        taskId,
        type: 'assigned',
        agent: agentJson,
        at: now,
        message: `Assigned to ${normalizedAgentId}`,
        payload: '{}',
      });
    }

    // Fetch and return the created task with derived state
    const [rawTask] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .limit(1);

    return NextResponse.json({ task: withDerivedState(rawTask) }, { status: 201 });
  } catch (error) {
    console.error('Error creating native task:', error);
    return NextResponse.json(
      { error: 'Failed to create task' },
      { status: 500 }
    );
  }
}
