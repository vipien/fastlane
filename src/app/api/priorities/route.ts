import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { itemPriorities } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { computePriorityScore, FibonacciScore } from '@/types';

// GET - Fetch all priorities or a specific item's priority
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');

    if (itemId) {
      // Return specific item priority
      const [priority] = await db
        .select()
        .from(itemPriorities)
        .where(eq(itemPriorities.itemId, itemId))
        .limit(1);

      return NextResponse.json({ priority: priority || null });
    }

    // Return all priorities
    const priorities = await db.select().from(itemPriorities);
    return NextResponse.json({ priorities });
  } catch (error) {
    console.error('Error fetching priorities:', error);
    return NextResponse.json(
      { error: 'Failed to fetch priorities' },
      { status: 500 }
    );
  }
}

// POST - Create or update a priority
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      itemId,
      sourceInstanceId,
      sourceType,
      isUrgent,
      isImportant,
      impactScore,
      urgencyScore,
      effortScore,
    } = body;

    if (!itemId || !sourceInstanceId || !sourceType) {
      return NextResponse.json(
        { error: 'Missing required fields: itemId, sourceInstanceId, sourceType' },
        { status: 400 }
      );
    }

    // Compute the cached score
    const computedScore = computePriorityScore(
      impactScore as FibonacciScore,
      urgencyScore as FibonacciScore,
      effortScore as FibonacciScore
    );

    const now = new Date();

    // Check if priority exists
    const [existing] = await db
      .select()
      .from(itemPriorities)
      .where(eq(itemPriorities.itemId, itemId))
      .limit(1);

    if (existing) {
      // Update existing priority
      await db
        .update(itemPriorities)
        .set({
          isUrgent,
          isImportant,
          impactScore,
          urgencyScore,
          effortScore,
          computedScore,
          updatedAt: now,
        })
        .where(eq(itemPriorities.itemId, itemId));
    } else {
      // Insert new priority
      await db.insert(itemPriorities).values({
        itemId,
        sourceInstanceId,
        sourceType,
        isUrgent,
        isImportant,
        impactScore,
        urgencyScore,
        effortScore,
        computedScore,
        createdAt: now,
        updatedAt: now,
      });
    }

    return NextResponse.json({ success: true, computedScore });
  } catch (error) {
    console.error('Error saving priority:', error);
    return NextResponse.json(
      { error: 'Failed to save priority' },
      { status: 500 }
    );
  }
}

// DELETE - Remove a priority
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId parameter' },
        { status: 400 }
      );
    }

    await db.delete(itemPriorities).where(eq(itemPriorities.itemId, itemId));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting priority:', error);
    return NextResponse.json(
      { error: 'Failed to delete priority' },
      { status: 500 }
    );
  }
}
