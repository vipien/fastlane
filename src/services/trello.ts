import { UnifiedCalendarItem, TrelloMetadata, TrelloCredentials } from '@/types';

interface TrelloCard {
  id: string;
  name: string;
  desc: string;
  due: string | null;
  dueComplete: boolean;
  url: string;
  labels: Array<{ id: string; name: string; color: string }>;
  idBoard: string;
  idList: string;
}

interface TrelloBoard {
  id: string;
  name: string;
}

interface TrelloList {
  id: string;
  name: string;
}

const TRELLO_API_BASE = 'https://api.trello.com/1';

export async function fetchTrelloCards(
  credentials: TrelloCredentials,
  startDate: string,
  endDate: string,
  instanceId: string,
  instanceColor: string
): Promise<UnifiedCalendarItem[]> {
  try {
    const authParams = `key=${credentials.apiKey}&token=${credentials.token}`;

    // Get all boards
    const boardsResponse = await fetch(
      `${TRELLO_API_BASE}/members/me/boards?${authParams}&filter=open`
    );
    if (!boardsResponse.ok) {
      console.error('Trello boards API error:', boardsResponse.status);
      return [];
    }
    const boards: TrelloBoard[] = await boardsResponse.json();

    // Filter boards if specific boardIds are configured
    let filteredBoards = boards;
    if (credentials.boardIds && credentials.boardIds.length > 0) {
      filteredBoards = boards.filter((b) => credentials.boardIds!.includes(b.id));
    }

    // Create a map of board names
    const boardMap = new Map(filteredBoards.map((b) => [b.id, b.name]));

    // Get cards assigned to the user with due dates
    const cardsResponse = await fetch(
      `${TRELLO_API_BASE}/members/me/cards?${authParams}&filter=visible&fields=name,desc,due,dueComplete,url,labels,idBoard,idList`
    );
    if (!cardsResponse.ok) {
      console.error('Trello cards API error:', cardsResponse.status);
      return [];
    }
    const allCards: TrelloCard[] = await cardsResponse.json();

    // Filter to only cards from allowed boards
    const cardsFromAllowedBoards =
      credentials.boardIds && credentials.boardIds.length > 0
        ? allCards.filter((c) => credentials.boardIds!.includes(c.idBoard))
        : allCards;

    // Get all lists for the boards we have cards on
    const boardIds = [...new Set(cardsFromAllowedBoards.map((c) => c.idBoard))];
    const listMap = new Map<string, string>();

    await Promise.all(
      boardIds.map(async (boardId) => {
        const listsResponse = await fetch(
          `${TRELLO_API_BASE}/boards/${boardId}/lists?${authParams}&fields=name`
        );
        if (listsResponse.ok) {
          const lists: TrelloList[] = await listsResponse.json();
          lists.forEach((l) => listMap.set(l.id, l.name));
        }
      })
    );

    // Filter cards with due dates in range, but keep cards without due dates
    const start = new Date(startDate);
    const end = new Date(endDate);

    const filteredCards = cardsFromAllowedBoards.filter((card) => {
      if (!card.due) return true;
      const dueDate = new Date(card.due);
      return dueDate >= start && dueDate <= end;
    });

    const fallbackStart = new Date().toISOString();

    return filteredCards.map((card): UnifiedCalendarItem => {
      const metadata: TrelloMetadata = {
        type: 'trello',
        boardName: boardMap.get(card.idBoard) || 'Unknown Board',
        listName: listMap.get(card.idList) || 'Unknown List',
        labels: card.labels.map((l) => ({
          name: l.name,
          color: l.color,
        })),
        isComplete: card.dueComplete,
      };

      return {
        id: `${instanceId}:${card.id}`,
        sourceInstanceId: instanceId,
        sourceType: 'trello',
        title: card.name,
        description: card.desc || undefined,
        start: card.due || fallbackStart,
        isAllDay: true,
        color: instanceColor,
        sourceUrl: card.url,
        metadata,
      };
    });
  } catch (error) {
    console.error('Error fetching Trello cards:', error);
    return [];
  }
}

export async function validateTrelloCredentials(
  credentials: TrelloCredentials
): Promise<boolean> {
  try {
    const authParams = `key=${credentials.apiKey}&token=${credentials.token}`;
    const response = await fetch(`${TRELLO_API_BASE}/members/me?${authParams}`);
    return response.ok;
  } catch {
    return false;
  }
}
