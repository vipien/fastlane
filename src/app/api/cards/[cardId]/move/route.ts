import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boardCards, columns } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// PUT /api/cards/[cardId]/move
// body: { boardId?, columnId, position?, assigneeAgentId? }
export async function PUT(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;

  try {
    const body = await request.json();
    const columnId = typeof body?.columnId === 'string' ? body.columnId : '';
    const boardId = typeof body?.boardId === 'string' ? body.boardId : undefined;
    const position = typeof body?.position === 'number' ? body.position : undefined;
    const assigneeAgentId = typeof body?.assigneeAgentId === 'string' ? body.assigneeAgentId : undefined;

    if (!columnId) {
      return NextResponse.json({ error: 'columnId is required' }, { status: 400 });
    }

    const colRows = await db.select().from(columns).where(eq(columns.id, columnId));
    if (!colRows[0]) return NextResponse.json({ error: 'Column not found' }, { status: 404 });

    const patch: Record<string, unknown> = {
      columnId,
      updatedAt: new Date(),
    };

    if (boardId) patch.boardId = boardId;
    if (position !== undefined) patch.position = position;
    if (assigneeAgentId !== undefined) patch.assigneeAgentId = assigneeAgentId;

    const res = await db.update(boardCards).set(patch).where(eq(boardCards.id, cardId));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Card not found' }, { status: 404 });
    }

    const updated = await db.select().from(boardCards).where(eq(boardCards.id, cardId));
    return NextResponse.json({ card: updated[0] });
  } catch (error) {
    console.error('Error moving card:', error);
    return NextResponse.json({ error: 'Failed to move card' }, { status: 500 });
  }
}
