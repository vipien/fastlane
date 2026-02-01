import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { TrelloCredentials } from '@/types';

const TRELLO_API_BASE = 'https://api.trello.com/1';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { itemId, targetListId, targetListName } = body;

    if (!itemId || !targetListId || !targetListName) {
      return NextResponse.json(
        { error: 'Missing required fields: itemId, targetListId, targetListName' },
        { status: 400 }
      );
    }

    // Extract sourceInstanceId and cardId from itemId (format: "instanceId:cardId")
    const colonIndex = itemId.indexOf(':');
    if (colonIndex === -1) {
      return NextResponse.json(
        { error: 'Invalid itemId format' },
        { status: 400 }
      );
    }

    const sourceInstanceId = itemId.substring(0, colonIndex);
    const cardId = itemId.substring(colonIndex + 1);

    if (!sourceInstanceId || !cardId) {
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

    if (!source || source.sourceType !== 'trello') {
      return NextResponse.json(
        { error: 'Trello source not found' },
        { status: 404 }
      );
    }

    // Decrypt credentials
    const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
    const credentials: TrelloCredentials = JSON.parse(credentialsJson);

    const authParams = `key=${credentials.apiKey}&token=${credentials.token}`;

    // Move the card to the new list
    const response = await fetch(
      `${TRELLO_API_BASE}/cards/${cardId}?${authParams}&idList=${targetListId}`,
      { method: 'PUT' }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Trello move card error:', response.status, errorText);
      return NextResponse.json(
        { error: `Failed to move card: ${errorText}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      newListId: targetListId,
      newListName: targetListName,
    });
  } catch (error) {
    console.error('Error moving Trello card:', error);
    return NextResponse.json(
      { error: 'Failed to move card' },
      { status: 500 }
    );
  }
}
