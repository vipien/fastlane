import { NextRequest, NextResponse } from 'next/server';
import { fetchGoogleCalendarEvents } from '@/services/google-calendar';
import { fetchOutlookCalendarEvents } from '@/services/outlook-calendar';
import { fetchTrelloCards } from '@/services/trello';
import { fetchSlackSavedItems } from '@/services/slack';
import { fetchJiraIssues } from '@/services/jira';
import {
  UnifiedCalendarItem,
  SourceConfig,
  SourceType,
  GoogleCalendarCredentials,
  OutlookCalendarCredentials,
  TrelloCredentials,
  SlackCredentials,
  JiraCredentials,
  DEFAULT_SOURCE_COLORS,
} from '@/types';
import { addDays, format, startOfWeek, parseISO } from 'date-fns';
import { db } from '@/db';
import { sourceConfigs, scheduledItems as scheduledItemsTable, nextItems as nextItemsTable, itemPriorities, nativeTasks, recurringTaskExceptions } from '@/db/schema';
import { decrypt } from '@/lib/encryption';
import { eq, asc, inArray } from 'drizzle-orm';
import { ItemPriorityData, getEisenhowerQuadrant, FibonacciScore } from '@/types';
import { generateOccurrences } from '@/lib/rrule-utils';

export const dynamic = 'force-dynamic';

// Singleton source ID for native tasks created in the app
const APP_TASKS_SOURCE_ID = 'app_tasks';

// Helper to convert a native task to UnifiedCalendarItem
function nativeTaskToCalendarItem(
  task: typeof nativeTasks.$inferSelect,
  occurrenceDate?: string // For recurring task occurrences
): UnifiedCalendarItem {
  // Use occurrence date if provided, otherwise use task's scheduled date
  const dateToUse = occurrenceDate || task.scheduledDate;

  const start = task.state === 'scheduled' && dateToUse
    ? task.scheduledTime
      ? `${dateToUse}T${task.scheduledTime}`
      : dateToUse
    : new Date().toISOString();

  // For recurring task occurrences, create a unique ID with the date
  const itemId = occurrenceDate ? `${task.id}:${occurrenceDate}` : task.id;

  return {
    id: itemId,
    sourceInstanceId: APP_TASKS_SOURCE_ID,
    sourceType: 'app',
    title: task.title,
    description: task.description || undefined,
    start,
    isAllDay: task.state !== 'scheduled' || !task.scheduledTime,
    color: DEFAULT_SOURCE_COLORS.app,
    sourceUrl: '',
    metadata: {
      type: 'app',
      state: task.state as 'unscheduled' | 'next' | 'scheduled',
      scheduledDate: dateToUse || undefined,
      scheduledTime: task.scheduledTime || undefined,
      isComplete: task.isComplete ?? false,
      isRecurring: task.isRecurring ?? false,
      rrule: task.rrule || undefined,
      parentTaskId: occurrenceDate ? task.id : undefined, // Track parent for occurrences
      createdAt: task.createdAt?.toISOString() ?? new Date().toISOString(),
      updatedAt: task.updatedAt?.toISOString(),
    },
  };
}

// Expand recurring tasks into individual occurrences within a date range
async function expandRecurringTask(
  task: typeof nativeTasks.$inferSelect,
  rangeStart: Date,
  rangeEnd: Date
): Promise<UnifiedCalendarItem[]> {
  if (!task.rrule || !task.scheduledDate) return [];

  // Get the start date from the task
  const dtstart = task.scheduledTime
    ? parseISO(`${task.scheduledDate}T${task.scheduledTime}`)
    : parseISO(task.scheduledDate);

  // Generate occurrences within the range
  const occurrences = generateOccurrences(task.rrule, dtstart, rangeStart, rangeEnd);

  // Get exceptions for this recurring task
  const exceptions = await db
    .select()
    .from(recurringTaskExceptions)
    .where(eq(recurringTaskExceptions.parentTaskId, task.id));

  const exceptionsMap = new Map(
    exceptions.map((e) => [e.originalDate, e])
  );

  // Convert occurrences to calendar items
  const items: UnifiedCalendarItem[] = [];

  for (const occurrence of occurrences) {
    const occurrenceDate = format(occurrence, 'yyyy-MM-dd');
    const exception = exceptionsMap.get(occurrenceDate);

    // Skip deleted occurrences
    if (exception?.exceptionType === 'deleted') continue;

    if (exception?.exceptionType === 'completed') {
      // Mark as completed
      const item = nativeTaskToCalendarItem(task, occurrenceDate);
      (item.metadata as { isComplete: boolean; completedAt?: string }).isComplete = true;
      (item.metadata as { completedAt?: string }).completedAt = exception.completedAt?.toISOString();
      items.push(item);
    } else if (exception?.exceptionType === 'modified') {
      // Use modified values
      const modifiedDate = exception.modifiedDate || occurrenceDate;
      const item = nativeTaskToCalendarItem(task, modifiedDate);
      if (exception.modifiedTitle) item.title = exception.modifiedTitle;
      if (exception.modifiedDescription) item.description = exception.modifiedDescription;
      if (exception.modifiedTime) {
        item.start = `${modifiedDate}T${exception.modifiedTime}`;
        item.isAllDay = false;
      }
      items.push(item);
    } else {
      // Normal occurrence
      items.push(nativeTaskToCalendarItem(task, occurrenceDate));
    }
  }

  return items;
}

// Demo data for testing without configured sources
function generateDemoData(): { items: UnifiedCalendarItem[]; unscheduled: UnifiedCalendarItem[] } {
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });

  // Demo source IDs
  const demoGcalId = 'demo_gcal';
  const demoTrelloId = 'demo_trello';
  const demoSlackId = 'demo_slack';

  const items: UnifiedCalendarItem[] = [
    {
      id: `${demoGcalId}:demo1`,
      sourceInstanceId: demoGcalId,
      sourceType: 'google_calendar',
      title: 'Team Standup',
      description: 'Daily sync with the engineering team',
      start: `${format(addDays(weekStart, 1), 'yyyy-MM-dd')}T09:00:00`,
      end: `${format(addDays(weekStart, 1), 'yyyy-MM-dd')}T09:30:00`,
      isAllDay: false,
      color: DEFAULT_SOURCE_COLORS.google_calendar,
      sourceUrl: 'https://calendar.google.com',
      metadata: {
        type: 'google_calendar',
        calendarName: 'Work',
        location: 'Google Meet',
        conferenceLink: 'https://meet.google.com/abc-defg-hij',
      },
    },
    {
      id: `${demoGcalId}:demo2`,
      sourceInstanceId: demoGcalId,
      sourceType: 'google_calendar',
      title: 'Product Review',
      description: 'Weekly product review with stakeholders',
      start: `${format(addDays(weekStart, 3), 'yyyy-MM-dd')}T14:00:00`,
      end: `${format(addDays(weekStart, 3), 'yyyy-MM-dd')}T15:00:00`,
      isAllDay: false,
      color: DEFAULT_SOURCE_COLORS.google_calendar,
      sourceUrl: 'https://calendar.google.com',
      metadata: {
        type: 'google_calendar',
        calendarName: 'Work',
        attendees: ['alice@company.com', 'bob@company.com'],
      },
    },
    {
      id: `${demoGcalId}:demo3`,
      sourceInstanceId: demoGcalId,
      sourceType: 'google_calendar',
      title: 'Dentist Appointment',
      start: `${format(addDays(weekStart, 4), 'yyyy-MM-dd')}T10:00:00`,
      end: `${format(addDays(weekStart, 4), 'yyyy-MM-dd')}T11:00:00`,
      isAllDay: false,
      color: DEFAULT_SOURCE_COLORS.google_calendar,
      sourceUrl: 'https://calendar.google.com',
      metadata: {
        type: 'google_calendar',
        calendarName: 'Personal',
        location: '123 Main St, Suite 100',
      },
    },
  ];

  const unscheduled: UnifiedCalendarItem[] = [
    {
      id: `${demoTrelloId}:demo1`,
      sourceInstanceId: demoTrelloId,
      sourceType: 'trello',
      title: 'Fix authentication bug',
      description: 'Users are getting logged out randomly. Need to investigate token expiration.',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.trello,
      sourceUrl: 'https://trello.com/c/abc123',
      metadata: {
        type: 'trello',
        boardName: 'Sprint 23',
        listName: 'In Progress',
        labels: [
          { name: 'Bug', color: 'red' },
          { name: 'High Priority', color: 'orange' },
        ],
        isComplete: false,
      },
    },
    {
      id: `${demoTrelloId}:demo2`,
      sourceInstanceId: demoTrelloId,
      sourceType: 'trello',
      title: 'Update documentation',
      description: 'Add API documentation for new endpoints',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.trello,
      sourceUrl: 'https://trello.com/c/def456',
      metadata: {
        type: 'trello',
        boardName: 'Sprint 23',
        listName: 'To Do',
        labels: [{ name: 'Documentation', color: 'blue' }],
        isComplete: false,
      },
    },
    {
      id: `${demoTrelloId}:demo3`,
      sourceInstanceId: demoTrelloId,
      sourceType: 'trello',
      title: 'Review PR #234',
      description: 'Code review for the new feature implementation',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.trello,
      sourceUrl: 'https://trello.com/c/ghi789',
      metadata: {
        type: 'trello',
        boardName: 'Sprint 23',
        listName: 'In Progress',
        labels: [{ name: 'Review', color: 'purple' }],
        isComplete: false,
      },
    },
    {
      id: `${demoSlackId}:unsched1`,
      sourceInstanceId: demoSlackId,
      sourceType: 'slack',
      title: 'Interesting article about React Server Components',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.slack,
      sourceUrl: 'https://slack.com/archives/C456',
      metadata: {
        type: 'slack',
        channelName: 'frontend',
        savedFrom: 'link',
        messagePreview: 'Great read about the new React patterns...',
        savedAt: new Date().toISOString(),
      },
    },
    {
      id: `${demoSlackId}:unsched2`,
      sourceInstanceId: demoSlackId,
      sourceType: 'slack',
      title: 'Follow up on client feedback',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.slack,
      sourceUrl: 'https://slack.com/archives/C789',
      metadata: {
        type: 'slack',
        channelName: 'client-abc',
        savedFrom: 'message',
        messagePreview: 'The client mentioned they want to discuss the timeline for phase 2...',
        savedAt: new Date().toISOString(),
      },
    },
    {
      id: `${demoSlackId}:unsched3`,
      sourceInstanceId: demoSlackId,
      sourceType: 'slack',
      title: 'Design system updates discussion',
      start: new Date().toISOString(),
      isAllDay: true,
      color: DEFAULT_SOURCE_COLORS.slack,
      sourceUrl: 'https://slack.com/archives/C101',
      metadata: {
        type: 'slack',
        channelName: 'design',
        savedFrom: 'message',
        messagePreview: 'We should consider updating our button components to match the new brand guidelines...',
        savedAt: new Date().toISOString(),
      },
    },
  ];

  return { items, unscheduled };
}

// Get demo sources for filter dropdown when no real sources configured
function getDemoSources(): SourceConfig[] {
  return [
    {
      id: 'demo_gcal',
      sourceType: 'google_calendar',
      displayName: 'Demo Calendar',
      color: DEFAULT_SOURCE_COLORS.google_calendar,
      enabled: true,
      sortOrder: 0,
    },
    {
      id: 'demo_trello',
      sourceType: 'trello',
      displayName: 'Demo Trello',
      color: DEFAULT_SOURCE_COLORS.trello,
      enabled: true,
      sortOrder: 1,
    },
    {
      id: 'demo_slack',
      sourceType: 'slack',
      displayName: 'Demo Slack',
      color: DEFAULT_SOURCE_COLORS.slack,
      enabled: true,
      sortOrder: 2,
    },
  ];
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const start = searchParams.get('start');
  const end = searchParams.get('end');

  if (!start || !end) {
    return NextResponse.json(
      { error: 'Missing start or end parameter' },
      { status: 400 }
    );
  }

  // Get user-scheduled items from database
  const userScheduledItems = await db.select().from(scheduledItemsTable);
  const scheduledItemsMap = new Map(
    userScheduledItems.map((item) => [item.itemId, item])
  );

  // Get next items from database
  const userNextItems = await db.select().from(nextItemsTable);
  const nextItemsMap = new Map(
    userNextItems.map((item) => [item.itemId, item])
  );

  // Get native tasks (created directly in the app)
  const allNativeTasks = await db.select().from(nativeTasks);

  // Get configured sources from database
  const configuredSources = await db
    .select()
    .from(sourceConfigs)
    .where(eq(sourceConfigs.enabled, true))
    .orderBy(asc(sourceConfigs.sortOrder));

  // If no sources configured, return demo data
  if (configuredSources.length === 0) {
    const demoData = generateDemoData();

    // Apply user scheduling to demo data
    const scheduled: UnifiedCalendarItem[] = [...demoData.items];
    const nextItems: UnifiedCalendarItem[] = [];
    const unscheduled: UnifiedCalendarItem[] = [];

    for (const item of demoData.unscheduled) {
      const userSchedule = scheduledItemsMap.get(item.id);
      const nextItemRecord = nextItemsMap.get(item.id);

      if (userSchedule) {
        const startDateTime = userSchedule.scheduledTime
          ? `${userSchedule.scheduledDate}T${userSchedule.scheduledTime}`
          : userSchedule.scheduledDate;
        scheduled.push({
          ...item,
          start: startDateTime,
          isAllDay: !userSchedule.scheduledTime,
        });
      } else if (nextItemRecord) {
        // Propagate isComplete status from database
        nextItems.push({
          ...item,
          isComplete: nextItemRecord.isComplete ?? item.isComplete ?? false,
        });
      } else {
        unscheduled.push(item);
      }
    }

    // Add native tasks (created in the app) based on their state
    const rangeStart = parseISO(start);
    const rangeEnd = parseISO(end);

    for (const task of allNativeTasks) {
      if (task.state === 'scheduled') {
        if (task.isRecurring && task.rrule) {
          // Expand recurring task into occurrences
          const occurrences = await expandRecurringTask(task, rangeStart, rangeEnd);
          scheduled.push(...occurrences);
        } else {
          scheduled.push(nativeTaskToCalendarItem(task));
        }
      } else if (task.state === 'next') {
        nextItems.push(nativeTaskToCalendarItem(task));
      } else {
        unscheduled.push(nativeTaskToCalendarItem(task));
      }
    }

    scheduled.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    // Build sources list (demo sources + app source if we have native tasks)
    const demoSources = getDemoSources();
    if (allNativeTasks.length > 0) {
      demoSources.push({
        id: APP_TASKS_SOURCE_ID,
        sourceType: 'app',
        displayName: 'Mis Tareas',
        color: DEFAULT_SOURCE_COLORS.app,
        enabled: true,
        sortOrder: demoSources.length,
      });
    }

    // Fetch priorities for demo items too
    const storedPriorities = await db.select().from(itemPriorities);
    const allDemoItemIds = new Set([
      ...scheduled.map((i) => i.id),
      ...unscheduled.map((i) => i.id),
      ...nextItems.map((i) => i.id),
    ]);

    const demoPrioritiesMap: Record<string, ItemPriorityData> = {};
    for (const p of storedPriorities) {
      if (allDemoItemIds.has(p.itemId)) {
        demoPrioritiesMap[p.itemId] = {
          itemId: p.itemId,
          isUrgent: p.isUrgent ?? undefined,
          isImportant: p.isImportant ?? undefined,
          eisenhowerQuadrant: getEisenhowerQuadrant(p.isUrgent ?? undefined, p.isImportant ?? undefined),
          impactScore: p.impactScore as FibonacciScore | undefined,
          urgencyScore: p.urgencyScore as FibonacciScore | undefined,
          effortScore: p.effortScore as FibonacciScore | undefined,
          computedScore: p.computedScore ?? undefined,
        };
      }
    }

    return NextResponse.json({
      items: scheduled,
      unscheduledItems: unscheduled,
      nextItems,
      sources: demoSources,
      priorities: demoPrioritiesMap,
      isDemo: true,
    });
  }

  try {
    // Fetch data from all configured sources in parallel
    const fetchPromises = configuredSources.map(async (source) => {
      try {
        // Decrypt credentials
        const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
        const credentials = JSON.parse(credentialsJson);

        const sourceType = source.sourceType as SourceType;

        switch (sourceType) {
          case 'google_calendar': {
            const creds = credentials as GoogleCalendarCredentials;
            const events = await fetchGoogleCalendarEvents(
              creds,
              start,
              end,
              source.id,
              source.color,
              source.displayName
            );
            return { type: 'scheduled' as const, items: events, source };
          }

          case 'outlook_calendar': {
            const creds = credentials as OutlookCalendarCredentials;
            const events = await fetchOutlookCalendarEvents(
              creds,
              start,
              end,
              source.id,
              source.color,
              source.displayName
            );
            return { type: 'scheduled' as const, items: events, source };
          }

          case 'trello': {
            const creds = credentials as TrelloCredentials;
            const cards = await fetchTrelloCards(
              creds,
              start,
              end,
              source.id,
              source.color
            );
            return { type: 'unschedulable' as const, items: cards, source };
          }

          case 'slack': {
            const creds = credentials as SlackCredentials;
            const slackData = await fetchSlackSavedItems(
              creds,
              source.id,
              source.color
            );
            return {
              type: 'mixed' as const,
              scheduled: slackData.scheduled,
              unscheduled: slackData.unscheduled,
              source,
            };
          }

          case 'jira': {
            const creds = credentials as JiraCredentials;
            const issues = await fetchJiraIssues(
              creds,
              start,
              end,
              source.id,
              source.color
            );
            return { type: 'unschedulable' as const, items: issues, source };
          }

          default:
            return null;
        }
      } catch (error) {
        console.error(`Error fetching from source ${source.id}:`, error);
        return null;
      }
    });

    const results = await Promise.all(fetchPromises);

    // Aggregate results
    const scheduledItems: UnifiedCalendarItem[] = [];
    const nextItems: UnifiedCalendarItem[] = [];
    const unscheduledItems: UnifiedCalendarItem[] = [];

    // Helper function to categorize an item
    const categorizeItem = (item: UnifiedCalendarItem) => {
      const userSchedule = scheduledItemsMap.get(item.id);
      const nextItemRecord = nextItemsMap.get(item.id);

      if (userSchedule) {
        const startDateTime = userSchedule.scheduledTime
          ? `${userSchedule.scheduledDate}T${userSchedule.scheduledTime}`
          : userSchedule.scheduledDate;
        scheduledItems.push({
          ...item,
          start: startDateTime,
          isAllDay: !userSchedule.scheduledTime,
        });
      } else if (nextItemRecord) {
        // Propagate isComplete status from database
        nextItems.push({
          ...item,
          isComplete: nextItemRecord.isComplete ?? item.isComplete ?? false,
        });
      } else {
        unscheduledItems.push(item);
      }
    };

    for (const result of results) {
      if (!result) continue;

      if (result.type === 'scheduled') {
        // Google Calendar events go directly to calendar
        scheduledItems.push(...result.items);
      } else if (result.type === 'unschedulable') {
        // Trello cards - check if user has scheduled them or marked as next
        for (const item of result.items) {
          categorizeItem(item);
        }
      } else if (result.type === 'mixed') {
        // Slack - has both scheduled (with assigned date) and unscheduled
        scheduledItems.push(...result.scheduled);
        for (const item of result.unscheduled) {
          categorizeItem(item);
        }
      }
    }

    // Add native tasks (created in the app) based on their state
    const rangeStart = parseISO(start);
    const rangeEnd = parseISO(end);

    for (const task of allNativeTasks) {
      if (task.state === 'scheduled') {
        if (task.isRecurring && task.rrule) {
          // Expand recurring task into occurrences
          const occurrences = await expandRecurringTask(task, rangeStart, rangeEnd);
          scheduledItems.push(...occurrences);
        } else {
          scheduledItems.push(nativeTaskToCalendarItem(task));
        }
      } else if (task.state === 'next') {
        nextItems.push(nativeTaskToCalendarItem(task));
      } else {
        unscheduledItems.push(nativeTaskToCalendarItem(task));
      }
    }

    // RECONCILIATION: Detect and preserve items that were scheduled/next but no longer returned by external sources
    // This handles items marked as "done" externally (Jira moved to Done, Slack emoji removed, etc.)
    const fetchedItemIds = new Set([
      ...scheduledItems.map((i) => i.id),
      ...unscheduledItems.map((i) => i.id),
      ...nextItems.map((i) => i.id),
    ]);

    // Check scheduled items in DB that weren't returned by API
    for (const dbItem of userScheduledItems) {
      // Skip if item was fetched from external source
      if (fetchedItemIds.has(dbItem.itemId)) continue;

      // Skip if no stored metadata (old record without preservation data)
      if (!dbItem.metadata || !dbItem.sourceInstanceId) continue;

      // Mark as complete in database if not already marked
      if (!dbItem.isComplete) {
        await db
          .update(scheduledItemsTable)
          .set({ isComplete: true, completedAt: new Date(), updatedAt: new Date() })
          .where(eq(scheduledItemsTable.itemId, dbItem.itemId));
      }

      // Reconstruct item from stored metadata
      try {
        const metadata = JSON.parse(dbItem.metadata);
        const startDateTime = dbItem.scheduledTime
          ? `${dbItem.scheduledDate}T${dbItem.scheduledTime}`
          : dbItem.scheduledDate;

        scheduledItems.push({
          id: dbItem.itemId,
          sourceInstanceId: dbItem.sourceInstanceId,
          sourceType: dbItem.sourceType as SourceType,
          title: dbItem.title || 'Untitled',
          description: dbItem.description || undefined,
          start: startDateTime,
          isAllDay: !dbItem.scheduledTime,
          color: dbItem.color || '#888888',
          sourceUrl: dbItem.sourceUrl || '',
          metadata: { ...metadata, isComplete: true },
        });
        fetchedItemIds.add(dbItem.itemId);
      } catch (e) {
        console.error(`Failed to reconstruct scheduled item ${dbItem.itemId}:`, e);
      }
    }

    // Check next items in DB that weren't returned by API
    for (const dbItem of userNextItems) {
      // Skip if item was fetched from external source
      if (fetchedItemIds.has(dbItem.itemId)) continue;

      // Skip if no stored metadata (old record without preservation data)
      if (!dbItem.metadata || !dbItem.sourceInstanceId) continue;

      // Mark as complete in database if not already marked
      if (!dbItem.isComplete) {
        await db
          .update(nextItemsTable)
          .set({ isComplete: true, completedAt: new Date() })
          .where(eq(nextItemsTable.itemId, dbItem.itemId));
      }

      // Reconstruct item from stored metadata
      try {
        const metadata = JSON.parse(dbItem.metadata);
        nextItems.push({
          id: dbItem.itemId,
          sourceInstanceId: dbItem.sourceInstanceId,
          sourceType: dbItem.sourceType as SourceType,
          title: dbItem.title || 'Untitled',
          description: dbItem.description || undefined,
          start: new Date().toISOString(),
          isAllDay: true,
          color: dbItem.color || '#888888',
          sourceUrl: dbItem.sourceUrl || '',
          metadata: { ...metadata, isComplete: true },
        });
        fetchedItemIds.add(dbItem.itemId);
      } catch (e) {
        console.error(`Failed to reconstruct next item ${dbItem.itemId}:`, e);
      }
    }

    // Sort scheduled items by start date
    scheduledItems.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    // Build sources list for client (without credentials)
    const sources: SourceConfig[] = configuredSources.map((s) => ({
      id: s.id,
      sourceType: s.sourceType as SourceType,
      displayName: s.displayName,
      color: s.color,
      enabled: s.enabled,
      sortOrder: s.sortOrder,
    }));

    // Add "Mis Tareas" source if there are any native tasks
    if (allNativeTasks.length > 0) {
      sources.push({
        id: APP_TASKS_SOURCE_ID,
        sourceType: 'app',
        displayName: 'Mis Tareas',
        color: DEFAULT_SOURCE_COLORS.app,
        enabled: true,
        sortOrder: sources.length,
      });
    }

    // PRIORITY RECONCILIATION: Fetch priorities and clean up orphaned entries
    const storedPriorities = await db.select().from(itemPriorities);

    // Find all current item IDs
    const allCurrentItemIds = new Set([
      ...scheduledItems.map((i) => i.id),
      ...unscheduledItems.map((i) => i.id),
      ...nextItems.map((i) => i.id),
    ]);

    // Find orphaned priorities (stored but item no longer exists)
    const orphanedPriorityIds = storedPriorities
      .filter((p) => !allCurrentItemIds.has(p.itemId))
      .map((p) => p.itemId);

    // Delete orphaned priorities
    if (orphanedPriorityIds.length > 0) {
      await db.delete(itemPriorities).where(inArray(itemPriorities.itemId, orphanedPriorityIds));
    }

    // Build priorities map for response (only valid priorities)
    const prioritiesMap: Record<string, ItemPriorityData> = {};
    for (const p of storedPriorities) {
      if (allCurrentItemIds.has(p.itemId)) {
        prioritiesMap[p.itemId] = {
          itemId: p.itemId,
          isUrgent: p.isUrgent ?? undefined,
          isImportant: p.isImportant ?? undefined,
          eisenhowerQuadrant: getEisenhowerQuadrant(p.isUrgent ?? undefined, p.isImportant ?? undefined),
          impactScore: p.impactScore as FibonacciScore | undefined,
          urgencyScore: p.urgencyScore as FibonacciScore | undefined,
          effortScore: p.effortScore as FibonacciScore | undefined,
          computedScore: p.computedScore ?? undefined,
        };
      }
    }

    return NextResponse.json({
      items: scheduledItems,
      unscheduledItems,
      nextItems,
      sources,
      priorities: prioritiesMap,
    });
  } catch (error) {
    console.error('Error fetching calendar data:', error);
    return NextResponse.json(
      { error: 'Failed to fetch calendar data' },
      { status: 500 }
    );
  }
}
