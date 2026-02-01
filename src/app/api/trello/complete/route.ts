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
    const { itemId, isComplete } = body;

    if (!itemId || typeof isComplete !== 'boolean') {
      return NextResponse.json(
        { error: 'Missing itemId or isComplete' },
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

    // Update Trello card
    const authParams = `key=${credentials.apiKey}&token=${credentials.token}`;

    // First, get the current card to check if it has a due date
    const cardResponse = await fetch(
      `${TRELLO_API_BASE}/cards/${cardId}?${authParams}&fields=due`
    );

    if (!cardResponse.ok) {
      const errorText = await cardResponse.text();
      console.error('Trello get card error:', cardResponse.status, errorText);
      return NextResponse.json(
        { error: 'Card not found in Trello' },
        { status: 404 }
      );
    }

    const card = await cardResponse.json();

    // If the card doesn't have a due date, we need to set one before marking complete
    // Set due date to today if not set
    if (!card.due && isComplete) {
      const today = new Date().toISOString();
      const setDueResponse = await fetch(
        `${TRELLO_API_BASE}/cards/${cardId}?${authParams}&due=${today}`,
        { method: 'PUT' }
      );
      if (!setDueResponse.ok) {
        console.error('Failed to set due date:', await setDueResponse.text());
      }
    }

    // Now update the completion status
    const response = await fetch(
      `${TRELLO_API_BASE}/cards/${cardId}?${authParams}&dueComplete=${isComplete}`,
      { method: 'PUT' }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Trello API error:', response.status, errorText);
      return NextResponse.json(
        { error: `Failed to update Trello card: ${errorText}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating Trello completion:', error);
    return NextResponse.json(
      { error: 'Failed to update completion status' },
      { status: 500 }
    );
  }
}
