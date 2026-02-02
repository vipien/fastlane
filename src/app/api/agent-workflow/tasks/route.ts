import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { nativeTasks, boardCards, columns, boards } from '@/db/schema';
import { eq, and, isNull, or, inArray } from 'drizzle-orm';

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
  // Board context
  boardId?: string;
  boardName?: string;
  columnId?: string;
  columnName?: string;
  position?: number;
}

// GET /api/agent-workflow/tasks
// Returns tasks grouped by agentId with board context
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get('agentId');
    const includeUnassigned = searchParams.get('includeUnassigned') === 'true';
    const boardIdFilter = searchParams.get('boardId');

    // Build conditions
    const conditions: ReturnType<typeof eq>[] = [];
    conditions.push(eq(nativeTasks.isComplete, false));

    if (agentId) {
      conditions.push(eq(nativeTasks.agentId, agentId));
    } else if (!includeUnassigned) {
      // By default, only return assigned tasks (not null agentId)
      // Actually we want all tasks for workflow view
    }

    // Get all tasks
    const tasks = await db.select().from(nativeTasks).where(and(...conditions));

    // Get board cards with board/column info
    const cards = await db
      .select({
        card: boardCards,
        column: columns,
        board: boards,
      })
      .from(boardCards)
      .innerJoin(columns, eq(boardCards.columnId, columns.id))
      .innerJoin(boards, eq(boardCards.boardId, boards.id));

    // Build a map of taskId -> board context
    const cardMap = new Map<string, { 
      boardId: string; 
      boardName: string; 
      columnId: string; 
      columnName: string; 
      position: number;
      assigneeAgentId: string | null;
    }>();
    
    for (const { card, column, board } of cards) {
      if (boardIdFilter && card.boardId !== boardIdFilter) continue;
      cardMap.set(card.taskId, {
        boardId: board.id,
        boardName: board.name,
        columnId: column.id,
        columnName: column.name,
        position: card.position,
        assigneeAgentId: card.assigneeAgentId,
      });
    }

    // Enrich tasks with board context
    const workflowTasks: WorkflowTask[] = tasks.map((task) => {
      const boardContext = cardMap.get(task.id);
      // Use card's assigneeAgentId if available, otherwise task's agentId
      const effectiveAgentId = boardContext?.assigneeAgentId ?? task.agentId;
      
      return {
        id: task.id,
        title: task.title,
        description: task.description,
        state: task.state,
        agentId: effectiveAgentId,
        isComplete: task.isComplete ?? false,
        scheduledDate: task.scheduledDate,
        scheduledTime: task.scheduledTime,
        source: task.source,
        startedAt: task.startedAt,
        failedAt: task.failedAt,
        lastError: task.lastError,
        createdAt: task.createdAt,
        ...(boardContext && {
          boardId: boardContext.boardId,
          boardName: boardContext.boardName,
          columnId: boardContext.columnId,
          columnName: boardContext.columnName,
          position: boardContext.position,
        }),
      };
    });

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
    const { taskId, agentId, columnId } = body;

    if (!taskId) {
      return NextResponse.json({ error: 'taskId is required' }, { status: 400 });
    }

    // Update task's agentId
    await db
      .update(nativeTasks)
      .set({ 
        agentId: agentId || null,
        updatedAt: new Date(),
      })
      .where(eq(nativeTasks.id, taskId));

    // If columnId provided, update board_card too
    if (columnId) {
      await db
        .update(boardCards)
        .set({ 
          assigneeAgentId: agentId || null,
          updatedAt: new Date(),
        })
        .where(eq(boardCards.taskId, taskId));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error assigning task:', error);
    return NextResponse.json({ error: 'Failed to assign task' }, { status: 500 });
  }
}
