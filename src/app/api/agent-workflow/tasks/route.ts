import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// GET /api/agent-workflow/tasks
export async function GET() {
  return NextResponse.json({ tasks: [] });
}
