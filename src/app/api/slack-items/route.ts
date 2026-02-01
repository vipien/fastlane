import { NextRequest, NextResponse } from 'next/server';
import { assignDateToSlackItem, removeDateFromSlackItem } from '@/services/slack';

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { slackItemId, assignedDate } = body;

    if (!slackItemId) {
      return NextResponse.json(
        { error: 'Missing slackItemId' },
        { status: 400 }
      );
    }

    // Extract the actual Slack item ID (remove the "slack:" prefix)
    const actualId = slackItemId.replace('slack:', '');

    if (assignedDate) {
      await assignDateToSlackItem(actualId, assignedDate);
    } else {
      await removeDateFromSlackItem(actualId);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating Slack item date:', error);
    return NextResponse.json(
      { error: 'Failed to update Slack item date' },
      { status: 500 }
    );
  }
}
