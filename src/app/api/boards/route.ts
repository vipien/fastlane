import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { boards } from '@/db/schema';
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
    const leadAgentId = typeof body?.leadAgentId === 'string' ? body.leadAgentId : undefined;

    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const id = body?.id && typeof body.id === 'string' ? body.id : `board_${nanoid(10)}`;

    await db.insert(boards).values({
      id,
      name,
      description,
      leadAgentId,
      createdAt: new Date(),
    });

    const created = await db.select().from(boards).where(eq(boards.id, id));
    return NextResponse.json({ board: created[0] }, { status: 201 });
  } catch (error) {
    console.error('Error creating board:', error);
    return NextResponse.json({ error: 'Failed to create board' }, { status: 500 });
  }
}
