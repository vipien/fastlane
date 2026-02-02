import { NextRequest, NextResponse } from 'next/server';
import { fetchTrelloCards } from '@/services/trello';
import { fetchSlackSavedItems } from '@/services/slack';
import { fetchJiraIssues } from '@/services/jira';
import { fetchGoogleCalendarEvents } from '@/services/google-calendar';
import { fetchOutlookCalendarEvents } from '@/services/outlook-calendar';
import {
  UnifiedCalendarItem,
  SourceConfig,
  SourceType,
  TrelloCredentials,
  SlackCredentials,
  JiraCredentials,
  DEFAULT_SOURCE_COLORS,
} from '@/types';
import { parseISO } from 'date-fns';
import { db } from '@/db';
import { sourceConfigs, tasks as tasksTable, recurringTaskExceptions } from '@/db/schema';
import { decrypt } from '@/lib/encryption';
import { eq, asc } from 'drizzle-orm';
import { generateOccurrences } from '@/lib/rrule-utils';
import { deriveState, type TaskState } from '@/lib/task-state';

export const dynamic = 'force-dynamic';

const APP_TASKS_SOURCE_ID = 'app_tasks';

// Convert a task to UnifiedCalendarItem
function taskToCalendarItem(
  task: typeof tasksTable.$inferSelect,
  occurrenceDate?: string
): UnifiedCalendarItem {
  const dateToUse = occurrenceDate || task.scheduledDate;
  // Derive state from real fields instead of using stored state
  const derivedState = deriveState(task);
  const isScheduled = derivedState === 'scheduled';
  
  const start = isScheduled && dateToUse
    ? task.scheduledTime
      ? `${dateToUse}T${task.scheduledTime}`
      : dateToUse
    : new Date().toISOString();

  const itemId = occurrenceDate ? `${task.id}:${occurrenceDate}` : task.id;

  return {
    id: itemId,
    sourceInstanceId: APP_TASKS_SOURCE_ID,
    sourceType: 'app',
    title: task.title,
    description: task.description || undefined,
    start,
    isAllDay: !isScheduled || !task.scheduledTime,
    color: DEFAULT_SOURCE_COLORS.app,
    sourceUrl: '',
    metadata: {
      type: 'app',
      state: derivedState as 'backlog' | 'scheduled' | 'completed',
      taskType: task.taskType as 'task' | 'event',
      scheduledDate: dateToUse || undefined,
      scheduledTime: task.scheduledTime || undefined,
      isComplete: task.isComplete ?? false,
      isRecurring: task.isRecurring ?? false,
      rrule: task.rrule || undefined,
      parentTaskId: occurrenceDate ? task.id : undefined,
      agentId: task.agentId || undefined,
      createdAt: task.createdAt?.toISOString() ?? new Date().toISOString(),
      updatedAt: task.updatedAt?.toISOString(),
    },
  };
}

// Expand recurring tasks
async function expandRecurringTask(
  task: typeof tasksTable.$inferSelect,
  rangeStart: Date,
  rangeEnd: Date
): Promise<UnifiedCalendarItem[]> {
  if (!task.rrule || !task.scheduledDate) return [];

  const dtstart = task.scheduledTime
    ? parseISO(`${task.scheduledDate}T${task.scheduledTime}`)
    : parseISO(task.scheduledDate);

  const occurrences = generateOccurrences(task.rrule, dtstart, rangeStart, rangeEnd);

  // Get exceptions for this task
  const exceptions = await db
    .select()
    .from(recurringTaskExceptions)
    .where(eq(recurringTaskExceptions.parentTaskId, task.id));

  const exceptionMap = new Map(exceptions.map((e) => [e.originalDate, e]));
  const results: UnifiedCalendarItem[] = [];

  for (const date of occurrences) {
    const dateStr = date.toISOString().split('T')[0];
    const exception = exceptionMap.get(dateStr);

    if (exception?.exceptionType === 'deleted') continue;

    if (exception?.exceptionType === 'completed') {
      const item = taskToCalendarItem(task, dateStr);
      if (item.metadata && item.metadata.type === 'app') {
        (item.metadata as { isComplete: boolean }).isComplete = true;
      }
      results.push(item);
    } else if (exception?.exceptionType === 'modified') {
      const modifiedTask = {
        ...task,
        title: exception.modifiedTitle || task.title,
        description: exception.modifiedDescription || task.description,
        scheduledDate: exception.modifiedDate || dateStr,
        scheduledTime: exception.modifiedTime || task.scheduledTime,
      };
      results.push(taskToCalendarItem(modifiedTask, dateStr));
    } else {
      results.push(taskToCalendarItem(task, dateStr));
    }
  }

  return results;
}

// GET /api/calendar
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');

  if (!start || !end) {
    return NextResponse.json({ error: 'Missing start or end parameter' }, { status: 400 });
  }

  const rangeStart = parseISO(start);
  const rangeEnd = parseISO(end);

  // Get all tasks
  const allTasks = await db.select().from(tasksTable);

  // Get configured sources
  const configuredSources = await db
    .select()
    .from(sourceConfigs)
    .where(eq(sourceConfigs.enabled, true))
    .orderBy(asc(sourceConfigs.sortOrder));

  const scheduledItems: UnifiedCalendarItem[] = [];
  const unscheduledItems: UnifiedCalendarItem[] = [];

  // Process tasks
  for (const task of allTasks) {
    if (task.isComplete) continue;

    // Only events show in calendar
    if (task.taskType === 'event') {
      if (task.agentId && task.scheduledDate) {
        if (task.isRecurring && task.rrule) {
          const occurrences = await expandRecurringTask(task, rangeStart, rangeEnd);
          scheduledItems.push(...occurrences);
        } else {
          scheduledItems.push(taskToCalendarItem(task));
        }
      } else {
        // Event without agent stays in backlog (unscheduled list)
        unscheduledItems.push(taskToCalendarItem(task));
      }
      continue;
    }

    // Tasks (no date) never show in calendar
  }

  // Fetch from external sources
  for (const source of configuredSources) {
    try {
      const credentialsJson = decrypt(source.credentialsEncrypted, source.credentialsIv);
      const credentials = JSON.parse(credentialsJson);
      const sourceType = source.sourceType as SourceType;

      if (sourceType === 'google_calendar') {
        const events = await fetchGoogleCalendarEvents(credentials, start, end, source.id, source.color, source.displayName);
        scheduledItems.push(...events);
      } else if (sourceType === 'outlook_calendar') {
        const events = await fetchOutlookCalendarEvents(credentials, start, end, source.id, source.color, source.displayName);
        scheduledItems.push(...events);
      } else if (sourceType === 'trello') {
        const trelloItems = await fetchTrelloCards(
          credentials as TrelloCredentials,
          start,
          end,
          source.id,
          source.color
        );
        // Trello items with due dates go to scheduled, others to unscheduled
        for (const item of trelloItems) {
          if (item.metadata && 'dueDate' in item.metadata && item.metadata.dueDate) {
            scheduledItems.push(item);
          } else {
            unscheduledItems.push(item);
          }
        }
      } else if (sourceType === 'slack') {
        const result = await fetchSlackSavedItems(credentials as SlackCredentials, source.id, source.color);
        unscheduledItems.push(...result.unscheduled);
      } else if (sourceType === 'jira') {
        const jiraItems = await fetchJiraIssues(credentials as JiraCredentials, start, end, source.id, source.color);
        unscheduledItems.push(...jiraItems);
      }
    } catch (error) {
      console.error(`Error fetching from ${source.sourceType}:`, error);
    }
  }

  // Sort scheduled items
  scheduledItems.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  // Build sources list
  const sources: SourceConfig[] = configuredSources.map((s) => ({
    id: s.id,
    sourceType: s.sourceType as SourceType,
    displayName: s.displayName,
    color: s.color,
    enabled: s.enabled,
    sortOrder: s.sortOrder,
  }));

  if (allTasks.length > 0) {
    sources.push({
      id: APP_TASKS_SOURCE_ID,
      sourceType: 'app',
      displayName: 'Mis Tareas',
      color: DEFAULT_SOURCE_COLORS.app,
      enabled: true,
      sortOrder: sources.length,
    });
  }

  return NextResponse.json({
    items: scheduledItems,
    unscheduledItems,
    nextItems: [], // Deprecated, kept for compatibility
    sources,
  });
}
