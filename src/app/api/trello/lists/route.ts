import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sourceConfigs } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { decrypt } from '@/lib/encryption';
import { TrelloCredentials } from '@/types';

const TRELLO_API_BASE = 'https://api.trello.com/1';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');

    if (!itemId) {
      return NextResponse.json(
        { error: 'Missing itemId parameter' },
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

    // Get the card to find its board ID and current list ID
    const cardResponse = await fetch(
      `${TRELLO_API_BASE}/cards/${cardId}?${authParams}&fields=idBoard,idList`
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
    const boardId = card.idBoard;
    const currentListId = card.idList;

    // Get all lists for the board
    const listsResponse = await fetch(
      `${TRELLO_API_BASE}/boards/${boardId}/lists?${authParams}&fields=id,name`
    );

    if (!listsResponse.ok) {
      const errorText = await listsResponse.text();
      console.error('Trello get lists error:', listsResponse.status, errorText);
      return NextResponse.json(
        { error: 'Failed to fetch board lists' },
        { status: 500 }
      );
    }

    const lists = await listsResponse.json();

    return NextResponse.json({
      lists: lists.map((list: { id: string; name: string }) => ({
        id: list.id,
        name: list.name,
      })),
      currentListId,
    });
  } catch (error) {
    console.error('Error fetching Trello lists:', error);
    return NextResponse.json(
      { error: 'Failed to fetch lists' },
      { status: 500 }
    );
  }
}
