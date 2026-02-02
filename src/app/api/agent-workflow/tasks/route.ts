import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { tasks as tasksTable } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export interface WorkflowTask {
  id: string;
  title: string;
  description: string | null;
  state: string;
  agentId: string | null;
  isComplete: boolean;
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
    const tasks = await db.select().from(tasksTable).where(and(...conditions));

    // Map to WorkflowTask
    const workflowTasks: WorkflowTask[] = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      state: task.state,
      agentId: task.agentId,
      isComplete: task.isComplete ?? false,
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

    // Update task's agentId
    await db
      .update(tasksTable)
      .set({ 
        agentId: agentId || null,
        updatedAt: new Date(),
      })
      .where(eq(tasksTable.id, taskId));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error assigning task:', error);
    return NextResponse.json({ error: 'Failed to assign task' }, { status: 500 });
  }
}
