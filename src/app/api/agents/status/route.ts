import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// GET /api/agents/status
export async function GET() {
  // placeholder mock
  return NextResponse.json({
    agents: [
      { id: 'lara', status: 'working', taskCount: 3 },
      { id: 'neo', status: 'idle', taskCount: 1 },
      { id: 'vera', status: 'waiting', taskCount: 0 },
    ],
  });
}
