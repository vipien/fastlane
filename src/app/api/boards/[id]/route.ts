import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boards, columns, boardCards, nativeTasks } from '@/db/schema';
import { asc, eq, inArray } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// GET /api/boards/[id] - board + columns + cards (+ tasks)
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const boardRows = await db.select().from(boards).where(eq(boards.id, id));
    const board = boardRows[0];
    if (!board) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 });
    }

    const cols = await db.select().from(columns).where(eq(columns.boardId, id)).orderBy(asc(columns.order));
    const cards = await db.select().from(boardCards).where(eq(boardCards.boardId, id)).orderBy(asc(boardCards.position));

    const taskIds = Array.from(new Set(cards.map((c) => c.taskId)));
    const tasks = taskIds.length
      ? await db.select().from(nativeTasks).where(inArray(nativeTasks.id, taskIds))
      : [];

    return NextResponse.json({ board, columns: cols, cards, tasks });
  } catch (error) {
    console.error('Error fetching board:', error);
    return NextResponse.json({ error: 'Failed to fetch board' }, { status: 500 });
  }
}

// PUT /api/boards/[id] - update
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const patch: Record<string, unknown> = {};

    if (body?.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) return NextResponse.json({ error: 'name cannot be empty' }, { status: 400 });
      patch.name = name;
    }
    if (body?.description !== undefined) {
      patch.description = typeof body.description === 'string' ? body.description : null;
    }
    if (body?.leadAgentId !== undefined) {
      patch.leadAgentId = typeof body.leadAgentId === 'string' ? body.leadAgentId : null;
    }

    const res = await db.update(boards).set(patch).where(eq(boards.id, id));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 });
    }

    const updated = await db.select().from(boards).where(eq(boards.id, id));
    return NextResponse.json({ board: updated[0] });
  } catch (error) {
    console.error('Error updating board:', error);
    return NextResponse.json({ error: 'Failed to update board' }, { status: 500 });
  }
}

// DELETE /api/boards/[id]
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const res = await db.delete(boards).where(eq(boards.id, id));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Board not found' }, { status: 404 });
    }
    // Cascades handled in SQL migration; in bootstrap DB, do best-effort cleanup.
    await db.delete(columns).where(eq(columns.boardId, id));
    await db.delete(boardCards).where(eq(boardCards.boardId, id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting board:', error);
    return NextResponse.json({ error: 'Failed to delete board' }, { status: 500 });
  }
}
