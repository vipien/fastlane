import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boards, columns } from '@/db/schema';
import { asc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// GET /api/boards - list boards
export async function GET() {
  try {
    const data = await db.select().from(boards).orderBy(asc(boards.createdAt));
    return NextResponse.json({ boards: data });
  } catch (error) {
    console.error('Error fetching boards:', error);
    return NextResponse.json({ error: 'Failed to fetch boards' }, { status: 500 });
  }
}

// POST /api/boards - create board
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const description = typeof body?.description === 'string' ? body.description : undefined;
    const leadAgentId = typeof body?.leadAgentId === 'string'
      ? body.leadAgentId
      : (typeof body?.lead === 'string' ? body.lead : undefined);

    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const id = body?.id && typeof body.id === 'string' ? body.id : `board_${nanoid(10)}`;

    const columnsInput = Array.isArray(body?.columns) ? body.columns : [];

    await db.insert(boards).values({
      id,
      name,
      description,
      leadAgentId,
      createdAt: new Date(),
    });

    for (const col of columnsInput) {
      const colName = typeof col?.name === 'string' ? col.name.trim() : '';
      if (!colName) continue;
      const colId = typeof col?.id === 'string' ? col.id : `col_${nanoid(10)}`;
      await db.insert(columns).values({
        id: colId,
        boardId: id,
        name: colName,
        order: typeof col?.order === 'number' ? col.order : 0,
        color: typeof col?.color === 'string' ? col.color : undefined,
        wipLimit: typeof col?.wipLimit === 'number' ? col.wipLimit : undefined,
        agentIds: Array.isArray(col?.agentIds) ? JSON.stringify(col.agentIds) : undefined,
        createdAt: new Date(),
      });
    }

    const created = await db.select().from(boards).where(eq(boards.id, id));
    const createdColumns = await db.select().from(columns).where(eq(columns.boardId, id));
    if (!created || created.length === 0) {
      return NextResponse.json({ error: 'Board created but not found' }, { status: 500 });
    }
    return NextResponse.json({ board: created[0], columns: createdColumns }, { status: 201 });
  } catch (error) {
    console.error('Error creating board:', error);
    return NextResponse.json({ error: 'Failed to create board' }, { status: 500 });
  }
}
