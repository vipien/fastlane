import { UnifiedCalendarItem, SlackMetadata, SlackCredentials } from '@/types';
import { db } from '@/db';
import { slackItemDates } from '@/db/schema';
import { eq } from 'drizzle-orm';

// The emoji used to mark messages for the app (📋 = clipboard)
export const SLACK_TRIGGER_EMOJI = 'clipboard';

interface SlackReaction {
  name: string;
  users: string[];
  count: number;
}

interface SlackReactionItem {
  type: 'message' | 'file';
  channel: string;
  message?: {
    type: string;
    text: string;
    ts: string;
    permalink: string;
    user?: string;
    reactions?: SlackReaction[];
  };
  file?: {
    id: string;
    name: string;
    permalink: string;
    timestamp: number;
    reactions?: SlackReaction[];
  };
}

interface SlackReactionsResponse {
  ok: boolean;
  items?: SlackReactionItem[];
  error?: string;
  response_metadata?: {
    next_cursor?: string;
  };
}

export async function fetchSlackSavedItems(
  credentials: SlackCredentials,
  instanceId: string,
  instanceColor: string
): Promise<{
  scheduled: UnifiedCalendarItem[];
  unscheduled: UnifiedCalendarItem[];
}> {
  try {
    // Fetch items user has reacted to
    const response = await fetch(
      `https://slack.com/api/reactions.list?limit=100`,
      {
        headers: {
          Authorization: `Bearer ${credentials.token}`,
        },
      }
    );

    if (!response.ok) {
      console.error('Slack API error:', response.status);
      return { scheduled: [], unscheduled: [] };
    }

    const data: SlackReactionsResponse = await response.json();

    if (!data.ok) {
      console.error('Slack API returned error:', data.error);
      return { scheduled: [], unscheduled: [] };
    }

    const items = data.items || [];
    console.log(`Slack: fetched ${items.length} reacted items, filtering for :${SLACK_TRIGGER_EMOJI}:`);

    // Helper to check if item has the trigger emoji
    const hasTriggerEmoji = (reactions?: SlackReaction[]): boolean => {
      if (!reactions) return false;
      return reactions.some((r) => r.name === SLACK_TRIGGER_EMOJI);
    };

    // Filter for items with the trigger emoji reaction
    const filteredItems = items.filter((item) => {
      if (item.type === 'message' && item.message) {
        return hasTriggerEmoji(item.message.reactions);
      }
      if (item.type === 'file' && item.file) {
        return hasTriggerEmoji(item.file.reactions);
      }
      return false;
    });

    console.log(`Slack: ${filteredItems.length} items with :${SLACK_TRIGGER_EMOJI}: emoji`);

    // Get assigned dates from database
    const assignedDates = await db.select().from(slackItemDates);
    const dateMap = new Map(assignedDates.map((d) => [d.slackItemId, d.assignedDate]));

    const scheduled: UnifiedCalendarItem[] = [];
    const unscheduled: UnifiedCalendarItem[] = [];

    for (const item of filteredItems) {
      let itemId: string;
      let title: string;
      let sourceUrl: string;
      let savedAt: string;
      let channelId: string | undefined;
      let messageTs: string | undefined;

      if (item.type === 'message' && item.message) {
        // Create unique ID from channel + timestamp
        itemId = `${item.channel}:${item.message.ts}`;
        title = item.message.text?.slice(0, 100) || 'Slack message';
        sourceUrl = item.message.permalink || '';
        // Convert Slack timestamp to ISO date
        savedAt = new Date(parseFloat(item.message.ts) * 1000).toISOString();
        channelId = item.channel;
        messageTs = item.message.ts;
      } else if (item.type === 'file' && item.file) {
        itemId = `file:${item.file.id}`;
        title = item.file.name || 'Slack file';
        sourceUrl = item.file.permalink || '';
        savedAt = new Date(item.file.timestamp * 1000).toISOString();
      } else {
        continue;
      }

      const metadata: SlackMetadata = {
        type: 'slack',
        channelId,
        messageTs,
        savedFrom: item.type,
        messagePreview: item.type === 'message' ? item.message?.text?.slice(0, 200) : undefined,
        savedAt,
      };

      const assignedDate = dateMap.get(itemId);

      const calendarItem: UnifiedCalendarItem = {
        id: `${instanceId}:${itemId}`,
        sourceInstanceId: instanceId,
        sourceType: 'slack',
        title: title.length > 100 ? title.slice(0, 97) + '...' : title,
        start: assignedDate || savedAt,
        isAllDay: true,
        color: instanceColor,
        sourceUrl,
        metadata,
      };

      if (assignedDate) {
        scheduled.push(calendarItem);
      } else {
        unscheduled.push(calendarItem);
      }
    }

    return { scheduled, unscheduled };
  } catch (error) {
    console.error('Error fetching Slack saved items:', error);
    return { scheduled: [], unscheduled: [] };
  }
}

export async function removeEmojiFromSlackMessage(
  credentials: SlackCredentials,
  channelId: string,
  messageTs: string
): Promise<boolean> {
  try {
    const response = await fetch('https://slack.com/api/reactions.remove', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        channel: channelId,
        timestamp: messageTs,
        name: SLACK_TRIGGER_EMOJI,
      }),
    });

    const data = await response.json();

    if (!data.ok) {
      // "no_reaction" means it was already removed - that's fine
      if (data.error !== 'no_reaction') {
        console.error('Failed to remove Slack emoji:', data.error);
        return false;
      }
    }

    console.log(`Slack: removed :${SLACK_TRIGGER_EMOJI}: from message`);
    return true;
  } catch (error) {
    console.error('Error removing Slack emoji:', error);
    return false;
  }
}

export async function validateSlackCredentials(
  credentials: SlackCredentials
): Promise<boolean> {
  try {
    const response = await fetch('https://slack.com/api/auth.test', {
      headers: {
        Authorization: `Bearer ${credentials.token}`,
      },
    });

    if (!response.ok) {
      return false;
    }

    const data = await response.json();
    return data.ok === true;
  } catch {
    return false;
  }
}

export async function assignDateToSlackItem(
  slackItemId: string,
  assignedDate: string
): Promise<void> {
  const existingRecord = await db
    .select()
    .from(slackItemDates)
    .where(eq(slackItemDates.slackItemId, slackItemId))
    .limit(1);

  if (existingRecord.length > 0) {
    await db
      .update(slackItemDates)
      .set({ assignedDate, updatedAt: new Date() })
      .where(eq(slackItemDates.slackItemId, slackItemId));
  } else {
    await db.insert(slackItemDates).values({
      slackItemId,
      assignedDate,
    });
  }
}

export async function removeDateFromSlackItem(slackItemId: string): Promise<void> {
  await db.delete(slackItemDates).where(eq(slackItemDates.slackItemId, slackItemId));
}
