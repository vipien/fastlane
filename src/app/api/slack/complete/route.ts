import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { SlackCredentials } from '@/types';
import { removeEmojiFromSlackMessage } from '@/services/slack';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { itemId } = body;

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId' },
        { status: 400 }
      );
    }

    // Extract sourceInstanceId and slackItemId from itemId
    // Format: "instanceId:channelId:messageTs" or "instanceId:file:fileId"
    const firstColonIndex = itemId.indexOf(':');
    if (firstColonIndex === -1) {
      return NextResponse.json(
        { error: 'Invalid itemId format' },
        { status: 400 }
      );
    }

    const sourceInstanceId = itemId.substring(0, firstColonIndex);
    const slackItemPart = itemId.substring(firstColonIndex + 1);

    // Parse the slack item part to get channelId and messageTs
    // Format is either "channelId:messageTs" or "file:fileId"
    const secondColonIndex = slackItemPart.indexOf(':');
    if (secondColonIndex === -1) {
      return NextResponse.json(
        { error: 'Invalid slackItemId format' },
        { status: 400 }
      );
    }

    const firstPart = slackItemPart.substring(0, secondColonIndex);
    const secondPart = slackItemPart.substring(secondColonIndex + 1);

    // Check if this is a file (we can't remove emoji from files the same way)
    if (firstPart === 'file') {
      return NextResponse.json(
        { error: 'Removing emoji from files is not supported yet' },
        { status: 400 }
      );
    }

    const channelId = firstPart;
    const messageTs = secondPart;

    if (!sourceInstanceId || !channelId || !messageTs) {
      return NextResponse.json(
        { error: 'Invalid itemId format' },
        { status: 400 }
      );
    }

    // Get source config to retrieve credentials
    const [source] = await db
      .select()
      .from(sourceConfigs)
      .where(eq(sourceConfigs.id, sourceInstanceId));

    if (!source || source.sourceType !== 'slack') {
      return NextResponse.json(
        { error: 'Slack source not found' },
        { status: 404 }
      );
    }

    // Decrypt credentials
    const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
    const credentials: SlackCredentials = JSON.parse(credentialsJson);

    // Remove the emoji from the message
    const success = await removeEmojiFromSlackMessage(credentials, channelId, messageTs);

    if (!success) {
      return NextResponse.json(
        { error: 'Failed to remove emoji from Slack message' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error completing Slack item:', error);
    return NextResponse.json(
      { error: 'Failed to complete Slack item' },
      { status: 500 }
    );
  }
}
