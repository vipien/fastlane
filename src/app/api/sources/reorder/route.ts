import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// POST /api/sources/reorder - Reorder sources by updating their sortOrder
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { orderedIds } = body;

    // Validate input
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json(
        { error: 'orderedIds must be a non-empty array of source IDs' },
        { status: 400 }
      );
    }

    // Update sortOrder for each source in a transaction-like manner
    // Each source gets its position in the array as its sortOrder
    const updates = orderedIds.map((id: string, index: number) =>
      db.update(sourceConfigs)
        .set({ sortOrder: index + 1, updatedAt: new Date() })
        .where(eq(sourceConfigs.id, id))
    );

    await Promise.all(updates);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error reordering sources:', error);
    return NextResponse.json(
      { error: 'Failed to reorder sources' },
      { status: 500 }
    );
  }
}
