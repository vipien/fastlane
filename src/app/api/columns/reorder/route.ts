import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { columns } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// PUT /api/columns/reorder
// body: { boardId: string, order: Array<{ id: string, order: number }> }
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const boardId = typeof body?.boardId === 'string' ? body.boardId : '';
    const order = Array.isArray(body?.order) ? body.order : [];

    if (!boardId || order.length === 0) {
      return NextResponse.json({ error: 'boardId and order are required' }, { status: 400 });
    }

    // Update each column order
    await db.transaction(async (tx) => {
      for (const item of order) {
        if (!item?.id || typeof item.order !== 'number') continue;
        await tx.update(columns).set({ order: item.order }).where(eq(columns.id, item.id));
      }
    });

    const updated = await db.select().from(columns).where(eq(columns.boardId, boardId));
    return NextResponse.json({ columns: updated });
  } catch (error) {
    console.error('Error reordering columns:', error);
    return NextResponse.json({ error: 'Failed to reorder columns' }, { status: 500 });
  }
}
