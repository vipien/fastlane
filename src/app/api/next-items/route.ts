import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { nextItems, scheduledItems } from '@/db/schema';
import { eq } from 'drizzle-orm';

// Add item to "Next"
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      itemId,
      // Item metadata for preservation
      sourceInstanceId,
      sourceType,
      title,
      description,
      color,
      sourceUrl,
      metadata,
    } = body;

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId' },
        { status: 400 }
      );
    }

    // Remove from scheduled items if it was scheduled
    await db.delete(scheduledItems).where(eq(scheduledItems.itemId, itemId));

    // Build values object
    // Note: description can be a complex object (e.g., Jira ADF format), so stringify if needed
    const values = {
      itemId,
      sourceInstanceId: sourceInstanceId || null,
      sourceType: sourceType || null,
      title: title || null,
      description: description ? (typeof description === 'object' ? JSON.stringify(description) : description) : null,
      color: color || null,
      sourceUrl: sourceUrl || null,
      metadata: metadata ? JSON.stringify(metadata) : null,
      isComplete: false,
    };

    // Check if item already exists
    const [existing] = await db
      .select({ itemId: nextItems.itemId })
      .from(nextItems)
      .where(eq(nextItems.itemId, itemId))
      .limit(1);

    if (existing) {
      // Update existing item
      await db
        .update(nextItems)
        .set({
          sourceInstanceId: values.sourceInstanceId,
          sourceType: values.sourceType,
          title: values.title,
          description: values.description,
          color: values.color,
          sourceUrl: values.sourceUrl,
          metadata: values.metadata,
        })
        .where(eq(nextItems.itemId, itemId));
    } else {
      // Insert new item
      await db.insert(nextItems).values(values);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error adding item to Next:', error);
    return NextResponse.json(
      { error: 'Failed to add item to Next', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// Remove item from "Next"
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

    await db.delete(nextItems).where(eq(nextItems.itemId, itemId));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing item from Next:', error);
    return NextResponse.json(
      { error: 'Failed to remove item from Next' },
      { status: 500 }
    );
  }
}

// Get all next items
export async function GET() {
  try {
    const items = await db.select().from(nextItems);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error fetching next items:', error);
    return NextResponse.json(
      { error: 'Failed to fetch next items' },
      { status: 500 }
    );
  }
}
