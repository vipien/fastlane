import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tasks as tasksTable, taskLogs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { withDerivedState } from '@/lib/task-state';

export const dynamic = 'force-dynamic';

// GET /api/tasks/[id] - Get a single task
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [rawTask] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    if (!rawTask) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    // Return task with derived state
    return NextResponse.json({ task: withDerivedState(rawTask) });
  } catch (error) {
    console.error('Error fetching task:', error);
    return NextResponse.json(
      { error: 'Failed to fetch task' },
      { status: 500 }
    );
  }
}

// PATCH /api/tasks/[id] - Update multi-agent fields (MVP v3)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Note: 'state' is ignored - it's derived dynamically from real fields
    const { agentId, isComplete, lastError, failedAt, inProgress } = body;

    const [existing] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const now = new Date();
    const updates: Record<string, unknown> = { updatedAt: now };

    // --- agentId assignment/unassignment
    let nextAgentId: string | null | undefined = undefined;
    if (agentId !== undefined) {
      if (agentId === null || agentId === '') {
        nextAgentId = null;
      } else if (typeof agentId === 'string') {
        nextAgentId = agentId.trim() || null;
      } else {
        return NextResponse.json({ error: 'agentId must be string or null' }, { status: 400 });
      }

      updates.agentId = nextAgentId;

      // Set startedAt on first assignment
      if (nextAgentId && !existing.startedAt) {
        updates.startedAt = now;
      }

      // Logs: assignment transitions
      const prevAgentId = existing.agentId ?? null;

      const mkAgentJson = (id: string) =>
        JSON.stringify({ id, name: id, sessionKey: `agent:${id}:main` });

      if (prevAgentId !== nextAgentId) {
        // If unassigning from someone
        if (prevAgentId && !nextAgentId) {
          await db.insert(taskLogs).values({
            id: nanoid(12),
            taskId: id,
            type: 'unassigned',
            agent: mkAgentJson(prevAgentId),
            at: now,
            message: `Unassigned from ${prevAgentId}`,
            payload: '{}',
          });
        }
        // If assigning to someone
        if (nextAgentId) {
          await db.insert(taskLogs).values({
            id: nanoid(12),
            taskId: id,
            type: 'assigned',
            agent: mkAgentJson(nextAgentId),
            at: now,
            message: `Assigned to ${nextAgentId}`,
            payload: '{}',
          });
        }
      }
    }

    // --- completion
    if (isComplete !== undefined) {
      if (typeof isComplete !== 'boolean') {
        return NextResponse.json({ error: 'isComplete must be boolean' }, { status: 400 });
      }
      updates.isComplete = isComplete;
      updates.completedAt = isComplete ? now : null;

      if (isComplete && !existing.isComplete) {
        await db.insert(taskLogs).values({
          id: nanoid(12),
          taskId: id,
          type: 'completed',
          agent: existing.agentId ? JSON.stringify({ id: existing.agentId, name: existing.agentId, sessionKey: `agent:${existing.agentId}:main` }) : null,
          at: now,
          message: 'Task completed',
          payload: '{}',
        });
      }
    }

    // --- failure
    if (failedAt !== undefined) {
      if (failedAt === null || failedAt === '') {
        updates.failedAt = null;
      } else {
        const dt = new Date(failedAt);
        if (Number.isNaN(dt.getTime())) {
          return NextResponse.json({ error: 'failedAt must be ISO date string' }, { status: 400 });
        }
        updates.failedAt = dt;
      }
    }

    if (lastError !== undefined) {
      if (lastError === null) updates.lastError = null;
      else if (typeof lastError === 'string') updates.lastError = lastError;
      else return NextResponse.json({ error: 'lastError must be string or null' }, { status: 400 });
    }

    // If marking failed now (failedAt set from null -> date)
    if (failedAt && !existing.failedAt) {
      await db.insert(taskLogs).values({
        id: nanoid(12),
        taskId: id,
        type: 'failed',
        agent: existing.agentId ? JSON.stringify({ id: existing.agentId, name: existing.agentId, sessionKey: `agent:${existing.agentId}:main` }) : null,
        at: now,
        message: 'Task failed',
        payload: JSON.stringify({ lastError: lastError ?? existing.lastError ?? null }),
      });
    }

    // --- inProgress
    if (inProgress !== undefined) {
      if (typeof inProgress !== 'boolean') {
        return NextResponse.json({ error: 'inProgress must be boolean' }, { status: 400 });
      }
      updates.inProgress = inProgress;

      // Log when starting/stopping work
      if (inProgress && !existing.inProgress) {
        await db.insert(taskLogs).values({
          id: nanoid(12),
          taskId: id,
          type: 'comment',
          agent: existing.agentId ? JSON.stringify({ id: existing.agentId, name: existing.agentId, sessionKey: `agent:${existing.agentId}:main` }) : null,
          at: now,
          message: 'Started working on task',
          payload: '{}',
        });
      } else if (!inProgress && existing.inProgress) {
        await db.insert(taskLogs).values({
          id: nanoid(12),
          taskId: id,
          type: 'comment',
          agent: existing.agentId ? JSON.stringify({ id: existing.agentId, name: existing.agentId, sessionKey: `agent:${existing.agentId}:main` }) : null,
          at: now,
          message: 'Paused work on task',
          payload: '{}',
        });
      }
    }

    // Apply update
    await db.update(tasksTable).set(updates).where(eq(tasksTable.id, id));

    const [rawTask] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    // Return task with derived state
    return NextResponse.json({ task: withDerivedState(rawTask) });
  } catch (error) {
    console.error('Error patching task:', error);
    return NextResponse.json({ error: 'Failed to patch task' }, { status: 500 });
  }
}

// PUT /api/tasks/[id] - Update a task
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    // Note: 'state' is ignored - it's derived dynamically from real fields
    const { title, description, taskType, scheduledDate, scheduledTime, rrule, isComplete, agentId } = body;

    // Check if task exists
    const [existing] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    // Build update object
    const updates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim() === '') {
        return NextResponse.json(
          { error: 'Title cannot be empty' },
          { status: 400 }
        );
      }
      updates.title = title.trim();
    }

    if (description !== undefined) {
      updates.description = description?.trim() || null;
    }

    if (taskType !== undefined) {
      const normalizedType = taskType === 'event' ? 'event' : 'task';
      updates.taskType = normalizedType;

      if (normalizedType === 'task') {
        // Tasks never have scheduling
        updates.scheduledDate = null;
        updates.scheduledTime = null;
        updates.rrule = null;
        updates.isRecurring = false;
      }
    }

    if (scheduledDate !== undefined) {
      updates.scheduledDate = scheduledDate || null;
    }

    if (scheduledTime !== undefined) {
      updates.scheduledTime = scheduledTime || null;
    }

    if (rrule !== undefined) {
      updates.rrule = rrule || null;
      updates.isRecurring = rrule ? true : false;
    }

    let normalizedAgentId: string | null | undefined = undefined;
    if (agentId !== undefined) {
      normalizedAgentId = agentId ? String(agentId).trim() : null;
      updates.agentId = normalizedAgentId;
    }

    // If task type is event, require scheduledDate
    const finalTaskType = (updates.taskType as string | undefined) || existing.taskType || 'task';
    if (finalTaskType === 'event') {
      const nextScheduledDate = (updates.scheduledDate as string | null | undefined) ?? existing.scheduledDate;
      if (!nextScheduledDate) {
        return NextResponse.json(
          { error: 'scheduledDate is required for event tasks' },
          { status: 400 }
        );
      }
      updates.orderIndex = null;
    }

    if (finalTaskType === 'task') {

      if (agentId !== undefined) {
        if (normalizedAgentId) {
          const existingOrders = await db
            .select({ orderIndex: tasksTable.orderIndex })
            .from(tasksTable)
            .where(eq(tasksTable.agentId, normalizedAgentId));
          const maxOrder = existingOrders.reduce((max, t) => Math.max(max, t.orderIndex ?? -1), -1);
          updates.orderIndex = maxOrder + 1;
        } else {
          updates.orderIndex = null;
        }
      }
    }

    if (isComplete !== undefined) {
      updates.isComplete = isComplete;
      updates.completedAt = isComplete ? new Date() : null;
    }

    // Update the task
    await db
      .update(tasksTable)
      .set(updates)
      .where(eq(tasksTable.id, id));

    // Fetch and return updated task with derived state
    const [rawTask] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    return NextResponse.json({ task: withDerivedState(rawTask) });
  } catch (error) {
    console.error('Error updating task:', error);
    return NextResponse.json(
      { error: 'Failed to update task' },
      { status: 500 }
    );
  }
}

// DELETE /api/tasks/[id] - Delete a task
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Check if task exists
    const [existing] = await db
      .select({ id: tasksTable.id })
      .from(tasksTable)
      .where(eq(tasksTable.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    // Delete the task
    await db.delete(tasksTable).where(eq(tasksTable.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting task:', error);
    return NextResponse.json(
      { error: 'Failed to delete task' },
      { status: 500 }
    );
  }
}
