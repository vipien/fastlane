import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { nativeTasks } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// GET /api/tasks/[id] - Get a single task
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [task] = await db
      .select()
      .from(nativeTasks)
      .where(eq(nativeTasks.id, id))
      .limit(1);

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ task });
  } catch (error) {
    console.error('Error fetching task:', error);
    return NextResponse.json(
      { error: 'Failed to fetch task' },
      { status: 500 }
    );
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
    const { title, description, state, scheduledDate, scheduledTime, rrule, isComplete } = body;

    // Check if task exists
    const [existing] = await db
      .select()
      .from(nativeTasks)
      .where(eq(nativeTasks.id, id))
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

    if (state !== undefined) {
      const validStates = ['unscheduled', 'next', 'scheduled'];
      if (!validStates.includes(state)) {
        return NextResponse.json(
          { error: `Invalid state. Must be one of: ${validStates.join(', ')}` },
          { status: 400 }
        );
      }
      updates.state = state;

      // Clear scheduling fields when moving to non-scheduled state
      if (state !== 'scheduled') {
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

    if (isComplete !== undefined) {
      updates.isComplete = isComplete;
      updates.completedAt = isComplete ? new Date() : null;
    }

    // Update the task
    await db
      .update(nativeTasks)
      .set(updates)
      .where(eq(nativeTasks.id, id));

    // Fetch and return updated task
    const [updatedTask] = await db
      .select()
      .from(nativeTasks)
      .where(eq(nativeTasks.id, id))
      .limit(1);

    return NextResponse.json({ task: updatedTask });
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
      .select({ id: nativeTasks.id })
      .from(nativeTasks)
      .where(eq(nativeTasks.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    // Delete the task
    await db.delete(nativeTasks).where(eq(nativeTasks.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting task:', error);
    return NextResponse.json(
      { error: 'Failed to delete task' },
      { status: 500 }
    );
  }
}
