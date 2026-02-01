import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boardCards, boards, columns, nativeTasks } from '@/db/schema';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// POST /api/boards/[id]/cards
// body: { taskId, columnId, position?, assigneeAgentId? }
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const body = await request.json();
    const taskId = typeof body?.taskId === 'string' ? body.taskId : '';
    const columnId = typeof body?.columnId === 'string' ? body.columnId : '';
    const position = typeof body?.position === 'number' ? body.position : 0;
    const assigneeAgentId = typeof body?.assigneeAgentId === 'string' ? body.assigneeAgentId : undefined;

    if (!taskId || !columnId) {
      return NextResponse.json({ error: 'taskId and columnId are required' }, { status: 400 });
    }

    const boardRows = await db.select().from(boards).where(eq(boards.id, id));
    if (!boardRows[0]) return NextResponse.json({ error: 'Board not found' }, { status: 404 });

    const colRows = await db.select().from(columns).where(and(eq(columns.id, columnId), eq(columns.boardId, id)));
    if (!colRows[0]) return NextResponse.json({ error: 'Column not found' }, { status: 404 });

    const taskRows = await db.select().from(nativeTasks).where(eq(nativeTasks.id, taskId));
    if (!taskRows[0]) return NextResponse.json({ error: 'Task not found' }, { status: 404 });

    // If card exists for task, update it (move)
    const existing = await db.select().from(boardCards).where(eq(boardCards.taskId, taskId));
    if (existing[0]) {
      await db.update(boardCards)
        .set({ boardId: id, columnId, position, assigneeAgentId, updatedAt: new Date() })
        .where(eq(boardCards.id, existing[0].id));

      const updated = await db.select().from(boardCards).where(eq(boardCards.id, existing[0].id));
      return NextResponse.json({ card: updated[0] });
    }

    const cardId = body?.id && typeof body.id === 'string' ? body.id : `card_${nanoid(10)}`;
    await db.insert(boardCards).values({
      id: cardId,
      taskId,
      boardId: id,
      columnId,
      position,
      assigneeAgentId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const created = await db.select().from(boardCards).where(eq(boardCards.id, cardId));
    return NextResponse.json({ card: created[0] }, { status: 201 });
  } catch (error) {
    console.error('Error creating board card:', error);
    return NextResponse.json({ error: 'Failed to create board card' }, { status: 500 });
  }
}
