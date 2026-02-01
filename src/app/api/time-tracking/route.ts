import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { timeTrackingSessions, timeTrackingPauses } from '@/db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';

export const dynamic = 'force-dynamic';

// Helper to calculate total paused seconds for a session
async function getTotalPausedSeconds(sessionId: string): Promise<number> {
  const pauses = await db
    .select()
    .from(timeTrackingPauses)
    .where(eq(timeTrackingPauses.sessionId, sessionId));

  const now = new Date();
  return pauses.reduce((total, pause) => {
    const pauseEnd = pause.resumedAt || now;
    const pauseDuration = Math.floor((pauseEnd.getTime() - pause.pausedAt.getTime()) / 1000);
    return total + pauseDuration;
  }, 0);
}

// GET - Fetch active sessions with pause info
export async function GET() {
  try {
    const activeSessions = await db
      .select()
      .from(timeTrackingSessions)
      .where(eq(timeTrackingSessions.isActive, true));

    // Enrich sessions with pause information
    const sessionsWithPauseInfo = await Promise.all(
      activeSessions.map(async (session) => {
        const totalPausedSeconds = await getTotalPausedSeconds(session.id);
        return {
          ...session,
          totalPausedSeconds,
        };
      })
    );

    return NextResponse.json({ sessions: sessionsWithPauseInfo });
  } catch (error) {
    console.error('Error fetching time tracking sessions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sessions' },
      { status: 500 }
    );
  }
}

// POST - Start a new session
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { itemId, title, color, startPaused = false } = body;

    if (!itemId || !title || !color) {
      return NextResponse.json(
        { error: 'Missing required fields: itemId, title, color' },
        { status: 400 }
      );
    }

    const id = nanoid(10);
    const now = new Date();

    await db.insert(timeTrackingSessions).values({
      id,
      itemId,
      title,
      color,
      startedAt: now,
      isActive: true,
      isPaused: startPaused,
    });

    // If starting paused, create initial pause record
    if (startPaused) {
      await db.insert(timeTrackingPauses).values({
        id: nanoid(10),
        sessionId: id,
        pausedAt: now,
      });
    }

    const session = {
      id,
      itemId,
      title,
      color,
      startedAt: now,
      endedAt: null,
      durationSeconds: null,
      isActive: true,
      isPaused: startPaused,
      totalPausedSeconds: 0,
    };

    return NextResponse.json({ session });
  } catch (error) {
    console.error('Error starting time tracking session:', error);
    return NextResponse.json(
      { error: 'Failed to start session' },
      { status: 500 }
    );
  }
}

// PATCH - Stop, pause, or resume a session
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, action = 'stop' } = body; // action: 'stop' | 'pause' | 'resume'

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Missing required field: sessionId' },
        { status: 400 }
      );
    }

    // Get the session
    const [session] = await db
      .select()
      .from(timeTrackingSessions)
      .where(eq(timeTrackingSessions.id, sessionId));

    if (!session) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    if (!session.isActive) {
      return NextResponse.json(
        { error: 'Session is already stopped' },
        { status: 400 }
      );
    }

    const now = new Date();

    if (action === 'pause') {
      if (session.isPaused) {
        return NextResponse.json(
          { error: 'Session is already paused' },
          { status: 400 }
        );
      }

      // Create pause record
      await db.insert(timeTrackingPauses).values({
        id: nanoid(10),
        sessionId,
        pausedAt: now,
      });

      // Update session
      await db
        .update(timeTrackingSessions)
        .set({ isPaused: true })
        .where(eq(timeTrackingSessions.id, sessionId));

      const totalPausedSeconds = await getTotalPausedSeconds(sessionId);

      return NextResponse.json({
        session: {
          ...session,
          isPaused: true,
          totalPausedSeconds,
        },
      });
    }

    if (action === 'resume') {
      if (!session.isPaused) {
        return NextResponse.json(
          { error: 'Session is not paused' },
          { status: 400 }
        );
      }

      // Find the active pause record and close it
      const [activePause] = await db
        .select()
        .from(timeTrackingPauses)
        .where(
          and(
            eq(timeTrackingPauses.sessionId, sessionId),
            isNull(timeTrackingPauses.resumedAt)
          )
        );

      if (activePause) {
        await db
          .update(timeTrackingPauses)
          .set({ resumedAt: now })
          .where(eq(timeTrackingPauses.id, activePause.id));
      }

      // Update session
      await db
        .update(timeTrackingSessions)
        .set({ isPaused: false })
        .where(eq(timeTrackingSessions.id, sessionId));

      const totalPausedSeconds = await getTotalPausedSeconds(sessionId);

      return NextResponse.json({
        session: {
          ...session,
          isPaused: false,
          totalPausedSeconds,
        },
      });
    }

    // Default action: stop
    // Close any active pause first
    if (session.isPaused) {
      const [activePause] = await db
        .select()
        .from(timeTrackingPauses)
        .where(
          and(
            eq(timeTrackingPauses.sessionId, sessionId),
            isNull(timeTrackingPauses.resumedAt)
          )
        );

      if (activePause) {
        await db
          .update(timeTrackingPauses)
          .set({ resumedAt: now })
          .where(eq(timeTrackingPauses.id, activePause.id));
      }
    }

    // Calculate effective duration (total time minus paused time)
    const totalPausedSeconds = await getTotalPausedSeconds(sessionId);
    const totalSeconds = Math.floor(
      (now.getTime() - session.startedAt.getTime()) / 1000
    );
    const effectiveDurationSeconds = totalSeconds - totalPausedSeconds;

    await db
      .update(timeTrackingSessions)
      .set({
        endedAt: now,
        durationSeconds: effectiveDurationSeconds,
        isActive: false,
        isPaused: false,
      })
      .where(eq(timeTrackingSessions.id, sessionId));

    return NextResponse.json({
      session: {
        ...session,
        endedAt: now,
        durationSeconds: effectiveDurationSeconds,
        isActive: false,
        isPaused: false,
        totalPausedSeconds,
      },
    });
  } catch (error) {
    console.error('Error updating time tracking session:', error);
    return NextResponse.json(
      { error: 'Failed to update session' },
      { status: 500 }
    );
  }
}
