import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boardCards } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// PATCH /api/cards/[cardId]
// body: { boardId?, columnId?, position?, assigneeAgentId? }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;

  try {
    const body = await request.json();
    const patch: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (body?.boardId !== undefined) patch.boardId = body.boardId;
    if (body?.columnId !== undefined) patch.columnId = body.columnId;
    if (body?.position !== undefined) patch.position = body.position;
    if (body?.assigneeAgentId !== undefined) patch.assigneeAgentId = body.assigneeAgentId;

    const res = await db.update(boardCards).set(patch).where(eq(boardCards.id, cardId));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Card not found' }, { status: 404 });
    }

    const updated = await db.select().from(boardCards).where(eq(boardCards.id, cardId));
    return NextResponse.json({ card: updated[0] });
  } catch (error) {
    console.error('Error updating card:', error);
    return NextResponse.json({ error: 'Failed to update card' }, { status: 500 });
  }
}

// DELETE /api/cards/[cardId]
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;

  try {
    const res = await db.delete(boardCards).where(eq(boardCards.id, cardId));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Card not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting card:', error);
    return NextResponse.json({ error: 'Failed to delete card' }, { status: 500 });
  }
}
