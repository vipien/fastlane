import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boardCards } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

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
