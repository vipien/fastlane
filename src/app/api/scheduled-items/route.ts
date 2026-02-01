import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { scheduledItems } from '@/db/schema';
import { eq } from 'drizzle-orm';

// Schedule an item (or update its schedule)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      itemId,
      scheduledDate,
      scheduledTime,
      // Item metadata for preservation
      sourceInstanceId,
      sourceType,
      title,
      description,
      color,
      sourceUrl,
      metadata,
    } = body;

    if (!itemId || !scheduledDate) {
      return NextResponse.json(
        { error: 'Missing itemId or scheduledDate' },
        { status: 400 }
      );
    }

    // Upsert the scheduled item with full metadata
    await db
      .insert(scheduledItems)
      .values({
        itemId,
        scheduledDate,
        scheduledTime: scheduledTime || null,
        sourceInstanceId: sourceInstanceId || null,
        sourceType: sourceType || null,
        title: title || null,
        description: description || null,
        color: color || null,
        sourceUrl: sourceUrl || null,
        metadata: metadata ? JSON.stringify(metadata) : null,
        isComplete: false,
      })
      .onConflictDoUpdate({
        target: scheduledItems.itemId,
        set: {
          scheduledDate,
          scheduledTime: scheduledTime || null,
          // Update metadata if provided
          ...(sourceInstanceId && { sourceInstanceId }),
          ...(sourceType && { sourceType }),
          ...(title && { title }),
          ...(description !== undefined && { description: description || null }),
          ...(color && { color }),
          ...(sourceUrl !== undefined && { sourceUrl: sourceUrl || null }),
          ...(metadata && { metadata: JSON.stringify(metadata) }),
          updatedAt: new Date(),
        },
      });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error scheduling item:', error);
    return NextResponse.json(
      { error: 'Failed to schedule item' },
      { status: 500 }
    );
  }
}

// Unschedule an item
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId' },
        { status: 400 }
      );
    }

    await db.delete(scheduledItems).where(eq(scheduledItems.itemId, itemId));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error unscheduling item:', error);
    return NextResponse.json(
      { error: 'Failed to unschedule item' },
      { status: 500 }
    );
  }
}

// Get all scheduled items
export async function GET() {
  try {
    const items = await db.select().from(scheduledItems);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error fetching scheduled items:', error);
    return NextResponse.json(
      { error: 'Failed to fetch scheduled items' },
      { status: 500 }
    );
  }
}
