import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boards, columns } from '@/db/schema';
import { asc, eq, max } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// GET /api/boards/[id]/columns
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const boardRows = await db.select().from(boards).where(eq(boards.id, id));
    if (!boardRows[0]) return NextResponse.json({ error: 'Board not found' }, { status: 404 });

    const cols = await db.select().from(columns).where(eq(columns.boardId, id)).orderBy(asc(columns.order));
    return NextResponse.json({ columns: cols });
  } catch (error) {
    console.error('Error fetching columns:', error);
    return NextResponse.json({ error: 'Failed to fetch columns' }, { status: 500 });
  }
}

// POST /api/boards/[id]/columns
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });

    const boardRows = await db.select().from(boards).where(eq(boards.id, id));
    if (!boardRows[0]) return NextResponse.json({ error: 'Board not found' }, { status: 404 });

    // Determine next order
    const maxOrder = await db.select({ value: max(columns.order) }).from(columns).where(eq(columns.boardId, id));
    const nextOrder = (maxOrder[0]?.value ?? -1) + 1;

    const colId = body?.id && typeof body.id === 'string' ? body.id : `col_${nanoid(10)}`;

    await db.insert(columns).values({
      id: colId,
      boardId: id,
      name,
      order: typeof body?.order === 'number' ? body.order : nextOrder,
      color: typeof body?.color === 'string' ? body.color : undefined,
      wipLimit: typeof body?.wipLimit === 'number' ? body.wipLimit : undefined,
      agentIds: Array.isArray(body?.agentIds) ? JSON.stringify(body.agentIds) : undefined,
      createdAt: new Date(),
    });

    const created = await db.select().from(columns).where(eq(columns.id, colId));
    return NextResponse.json({ column: created[0] }, { status: 201 });
  } catch (error) {
    console.error('Error creating column:', error);
    return NextResponse.json({ error: 'Failed to create column' }, { status: 500 });
  }
}
