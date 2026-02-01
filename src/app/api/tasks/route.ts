import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { nativeTasks } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// Singleton source ID for native tasks
const APP_TASKS_SOURCE_ID = 'app_tasks';

// GET /api/tasks - List all native tasks
export async function GET() {
  try {
    const tasks = await db.select().from(nativeTasks);

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error('Error fetching native tasks:', error);
    return NextResponse.json(
      { error: 'Failed to fetch tasks' },
      { status: 500 }
    );
  }
}

// POST /api/tasks - Create a new native task
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, description, state = 'unscheduled', scheduledDate, scheduledTime, rrule } = body;

    // Validate required fields
    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json(
        { error: 'Title is required' },
        { status: 400 }
      );
    }

    // Validate state
    const validStates = ['unscheduled', 'next', 'scheduled'];
    if (!validStates.includes(state)) {
      return NextResponse.json(
        { error: `Invalid state. Must be one of: ${validStates.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate scheduled date for scheduled tasks
    if (state === 'scheduled' && !scheduledDate) {
      return NextResponse.json(
        { error: 'scheduledDate is required for scheduled tasks' },
        { status: 400 }
      );
    }

    // Generate unique ID
    const taskId = `${APP_TASKS_SOURCE_ID}:${nanoid(10)}`;

    // Create the task
    await db.insert(nativeTasks).values({
      id: taskId,
      title: title.trim(),
      description: description?.trim() || null,
      state,
      scheduledDate: state === 'scheduled' ? scheduledDate : null,
      scheduledTime: state === 'scheduled' ? scheduledTime || null : null,
      rrule: state === 'scheduled' && rrule ? rrule : null,
      isRecurring: state === 'scheduled' && rrule ? true : false,
      isComplete: false,
    });

    // Fetch and return the created task
    const [newTask] = await db
      .select()
      .from(nativeTasks)
      .where(eq(nativeTasks.id, taskId))
      .limit(1);

    return NextResponse.json({ task: newTask }, { status: 201 });
  } catch (error) {
    console.error('Error creating native task:', error);
    return NextResponse.json(
      { error: 'Failed to create task' },
      { status: 500 }
    );
  }
}
