import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tasks as tasksTable } from '@/db/schema';
import { eq, and, asc } from 'drizzle-orm';
import { deriveState } from '@/lib/task-state';

export const dynamic = 'force-dynamic';

export interface WorkflowTask {
  id: string;
  title: string;
  description: string | null;
  state: string;
  taskType: 'task' | 'event';
  agentId: string | null;
  orderIndex: number | null;
  isComplete: boolean;
  inProgress: boolean;
  scheduledDate: string | null;
  scheduledTime: string | null;
  source: string;
  startedAt: Date | null;
  failedAt: Date | null;
  lastError: string | null;
  createdAt: Date | null;
}

// GET /api/agent-workflow/tasks
// Returns tasks grouped by agentId
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');

    // Build conditions
    const conditions: ReturnType<typeof eq>[] = [];
    conditions.push(eq(tasksTable.isComplete, false));

    if (agentId) {
      conditions.push(eq(tasksTable.agentId, agentId));
    }

    // Get all tasks
    const allTasks = await db
      .select()
      .from(tasksTable)
      .where(and(...conditions))
      .orderBy(asc(tasksTable.orderIndex), asc(tasksTable.createdAt));

    // Map to WorkflowTask with derived state
    const workflowTasks: WorkflowTask[] = allTasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      state: deriveState(task), // Derived from real fields
      taskType: task.taskType as 'task' | 'event',
      agentId: task.agentId,
      orderIndex: task.orderIndex ?? null,
      isComplete: task.isComplete ?? false,
      inProgress: task.inProgress ?? false,
      scheduledDate: task.scheduledDate,
      scheduledTime: task.scheduledTime,
      source: task.source,
      startedAt: task.startedAt,
      failedAt: task.failedAt,
      lastError: task.lastError,
      createdAt: task.createdAt,
    }));

    // Group by agentId
    const byAgent: Record<string, WorkflowTask[]> = {};
    for (const task of workflowTasks) {
      const key = task.agentId || '__unassigned__';
      if (!byAgent[key]) byAgent[key] = [];
      byAgent[key].push(task);
    }

    return NextResponse.json({ 
      tasks: workflowTasks,
      byAgent,
    });
  } catch (error) {
    console.error('Error fetching workflow tasks:', error);
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 });
  }
}

// POST /api/agent-workflow/tasks - Assign task to agent
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { taskId, agentId } = body;

    if (!taskId) {
      return NextResponse.json({ error: 'taskId is required' }, { status: 400 });
    }

    const normalizedAgentId = typeof agentId === 'string' && agentId.trim() ? agentId.trim() : null;

    let nextOrderIndex: number | null = null;
    if (normalizedAgentId) {
      const existing = await db
        .select({ orderIndex: tasksTable.orderIndex })
        .from(tasksTable)
        .where(eq(tasksTable.agentId, normalizedAgentId));
      const maxOrder = existing.reduce((max, t) => Math.max(max, t.orderIndex ?? -1), -1);
      nextOrderIndex = maxOrder + 1;
    }

    // Update task's agentId + order
    await db
      .update(tasksTable)
      .set({ 
        agentId: normalizedAgentId,
        orderIndex: normalizedAgentId ? nextOrderIndex : null,
        updatedAt: new Date(),
      })
      .where(eq(tasksTable.id, taskId));

    return NextResponse.json({ success: true, orderIndex: nextOrderIndex });
  } catch (error) {
    console.error('Error assigning task:', error);
    return NextResponse.json({ error: 'Failed to assign task' }, { status: 500 });
  }
}

// PUT /api/agent-workflow/tasks - Reorder tasks for agent
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentId, orderedTaskIds } = body as { agentId?: string; orderedTaskIds?: string[] };

    if (!agentId || !Array.isArray(orderedTaskIds)) {
      return NextResponse.json({ error: 'agentId and orderedTaskIds are required' }, { status: 400 });
    }

    const now = new Date();
    for (let i = 0; i < orderedTaskIds.length; i += 1) {
      const taskId = orderedTaskIds[i];
      await db
        .update(tasksTable)
        .set({ orderIndex: i, updatedAt: now })
        .where(and(eq(tasksTable.id, taskId), eq(tasksTable.agentId, agentId)));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error reordering tasks:', error);
    return NextResponse.json({ error: 'Failed to reorder tasks' }, { status: 500 });
  }
}
