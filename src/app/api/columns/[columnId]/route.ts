import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { columns } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// PUT /api/columns/[columnId]
export async function PUT(request: NextRequest, { params }: { params: Promise<{ columnId: string }> }) {
  const { columnId } = await params;

  try {
    const body = await request.json();
    const patch: Record<string, unknown> = {};

    if (body?.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) return NextResponse.json({ error: 'name cannot be empty' }, { status: 400 });
      patch.name = name;
    }
    if (body?.color !== undefined) {
      patch.color = typeof body.color === 'string' ? body.color : null;
    }
    if (body?.wipLimit !== undefined) {
      const wip = typeof body.wipLimit === 'number' ? body.wipLimit : null;
      patch.wipLimit = wip;
    }
    if (body?.agentIds !== undefined) {
      patch.agentIds = Array.isArray(body.agentIds) ? JSON.stringify(body.agentIds) : null;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const res = await db.update(columns).set(patch).where(eq(columns.id, columnId));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Column not found' }, { status: 404 });
    }

    const updated = await db.select().from(columns).where(eq(columns.id, columnId));
    return NextResponse.json({ column: updated[0] });
  } catch (error) {
    console.error('Error updating column:', error);
    return NextResponse.json({ error: 'Failed to update column' }, { status: 500 });
  }
}

// DELETE /api/columns/[columnId]
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ columnId: string }> }) {
  const { columnId } = await params;

  try {
    const res = await db.delete(columns).where(eq(columns.id, columnId));
    if (res.changes === 0) {
      return NextResponse.json({ error: 'Column not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting column:', error);
    return NextResponse.json({ error: 'Failed to delete column' }, { status: 500 });
  }
}
