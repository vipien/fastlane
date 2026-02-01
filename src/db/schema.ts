import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Source configurations - stores encrypted credentials for each source instance
export const sourceConfigs = sqliteTable('source_configs', {
  id: text('id').primaryKey(), // e.g., "gcal_abc123"
  sourceType: text('source_type').notNull(), // 'google_calendar' | 'trello' | 'slack'
  displayName: text('display_name').notNull(), // User-friendly name
  color: text('color').notNull(), // Hex color
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  credentialsEncrypted: text('credentials_encrypted').notNull(),
  credentialsIv: text('credentials_iv').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type SourceConfig = typeof sourceConfigs.$inferSelect;
export type NewSourceConfig = typeof sourceConfigs.$inferInsert;

export const slackItemDates = sqliteTable('slack_item_dates', {
  slackItemId: text('slack_item_id').primaryKey(),
  assignedDate: text('assigned_date').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type SlackItemDate = typeof slackItemDates.$inferSelect;
export type NewSlackItemDate = typeof slackItemDates.$inferInsert;

// General scheduled items table (for Trello cards and Slack items dragged to calendar)
export const scheduledItems = sqliteTable('scheduled_items', {
  itemId: text('item_id').primaryKey(), // e.g., "trello:abc123" or "slack:xyz789"
  scheduledDate: text('scheduled_date').notNull(), // e.g., "2024-01-20"
  scheduledTime: text('scheduled_time'), // e.g., "14:30" (optional)
  // Item metadata for preservation when external source no longer returns the item
  sourceInstanceId: text('source_instance_id'), // e.g., "trello_abc123"
  sourceType: text('source_type'), // 'trello' | 'slack' | 'jira'
  title: text('title'),
  description: text('description'),
  color: text('color'),
  sourceUrl: text('source_url'),
  metadata: text('metadata'), // JSON string of type-specific metadata (TrelloMetadata, JiraMetadata, etc.)
  isComplete: integer('is_complete', { mode: 'boolean' }).default(false),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type ScheduledItem = typeof scheduledItems.$inferSelect;
export type NewScheduledItem = typeof scheduledItems.$inferInsert;

// Next items - items marked as "next up" but without a specific scheduled time
export const nextItems = sqliteTable('next_items', {
  itemId: text('item_id').primaryKey(), // e.g., "trello:abc123" or "slack:xyz789"
  // Item metadata for preservation when external source no longer returns the item
  sourceInstanceId: text('source_instance_id'), // e.g., "trello_abc123"
  sourceType: text('source_type'), // 'trello' | 'slack' | 'jira'
  title: text('title'),
  description: text('description'),
  color: text('color'),
  sourceUrl: text('source_url'),
  metadata: text('metadata'), // JSON string of type-specific metadata
  isComplete: integer('is_complete', { mode: 'boolean' }).default(false),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  addedAt: integer('added_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type NextItem = typeof nextItems.$inferSelect;
export type NewNextItem = typeof nextItems.$inferInsert;

// Item priorities - stores priority data for any item (scheduled, next, or unscheduled)
export const itemPriorities = sqliteTable('item_priorities', {
  itemId: text('item_id').primaryKey(), // e.g., "trello_abc:cardId" or "jira_xyz:issueKey"

  // Eisenhower Matrix fields
  isUrgent: integer('is_urgent', { mode: 'boolean' }),
  isImportant: integer('is_important', { mode: 'boolean' }),

  // Custom Score fields (Fibonacci: 1, 2, 3, 5, 8)
  impactScore: integer('impact_score'),
  urgencyScore: integer('urgency_score'),
  effortScore: integer('effort_score'),
  computedScore: integer('computed_score'), // Cached: impact*3 + urgency*2 - effort*1

  // Reference data for orphan detection
  sourceInstanceId: text('source_instance_id').notNull(),
  sourceType: text('source_type').notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type ItemPriority = typeof itemPriorities.$inferSelect;
export type NewItemPriority = typeof itemPriorities.$inferInsert;

// Task logs - audit/event stream for native_tasks (multi-agent)
export const taskLogs = sqliteTable('task_logs', {
  id: text('id').primaryKey(), // nanoid
  taskId: text('task_id').notNull(), // FK to native_tasks.id (logical)
  type: text('type').notNull(), // 'created'|'assigned'|'unassigned'|'completed'|'failed'|'comment'
  agent: text('agent'), // JSON string: {id,name,sessionKey} (nullable)
  at: integer('at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  message: text('message'),
  payload: text('payload').default('{}'), // JSON string
});

export type TaskLog = typeof taskLogs.$inferSelect;
export type NewTaskLog = typeof taskLogs.$inferInsert;

// Native tasks - tasks created directly in the app (not from external sources)
export const nativeTasks = sqliteTable('native_tasks', {
  id: text('id').primaryKey(), // Format: "app_tasks:uuid"
  title: text('title').notNull(),
  description: text('description'),
  isComplete: integer('is_complete', { mode: 'boolean' }).default(false),
  completedAt: integer('completed_at', { mode: 'timestamp' }),

  // Multi-agent fields (MVP v3)
  agentId: text('agent_id'), // "neo" | "lara" | null (no FK)
  startedAt: integer('started_at', { mode: 'timestamp' }),
  failedAt: integer('failed_at', { mode: 'timestamp' }),
  lastError: text('last_error'),

  // State determines where the task appears: unscheduled (inbox), next, or scheduled
  state: text('state').notNull().default('unscheduled'), // 'unscheduled' | 'next' | 'scheduled'
  // For scheduled tasks
  scheduledDate: text('scheduled_date'), // e.g., "2024-01-20"
  scheduledTime: text('scheduled_time'), // e.g., "14:30" (optional)
  // Recurring task fields
  rrule: text('rrule'), // RFC 5545 RRULE string, e.g., "FREQ=WEEKLY;BYDAY=MO,WE,FR"
  isRecurring: integer('is_recurring', { mode: 'boolean' }).default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type NativeTask = typeof nativeTasks.$inferSelect;
export type NewNativeTask = typeof nativeTasks.$inferInsert;

// Recurring task exceptions - stores modifications/completions/deletions for individual occurrences
export const recurringTaskExceptions = sqliteTable('recurring_task_exceptions', {
  id: text('id').primaryKey(), // Format: "app_tasks:parentId:YYYY-MM-DD"
  parentTaskId: text('parent_task_id').notNull(), // Reference to the recurring task
  originalDate: text('original_date').notNull(), // The date this exception applies to (YYYY-MM-DD)
  exceptionType: text('exception_type').notNull(), // 'completed' | 'modified' | 'deleted'
  // For completed exceptions
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  // For modified exceptions (override the parent's values)
  modifiedTitle: text('modified_title'),
  modifiedDescription: text('modified_description'),
  modifiedDate: text('modified_date'), // Rescheduled date (YYYY-MM-DD)
  modifiedTime: text('modified_time'), // Rescheduled time (HH:mm)
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type RecurringTaskException = typeof recurringTaskExceptions.$inferSelect;
export type NewRecurringTaskException = typeof recurringTaskExceptions.$inferInsert;

// Time tracking sessions - stores active and completed time tracking sessions
export const timeTrackingSessions = sqliteTable('time_tracking_sessions', {
  id: text('id').primaryKey(), // nanoid
  itemId: text('item_id').notNull(), // e.g., "trello:abc123" or "app_tasks:xyz"
  title: text('title').notNull(), // Cached title for display
  color: text('color').notNull(), // Cached color for display
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull(),
  endedAt: integer('ended_at', { mode: 'timestamp' }),
  durationSeconds: integer('duration_seconds'), // Calculated when session ends (excludes paused time)
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  isPaused: integer('is_paused', { mode: 'boolean' }).notNull().default(false),
});

export type TimeTrackingSession = typeof timeTrackingSessions.$inferSelect;
export type NewTimeTrackingSession = typeof timeTrackingSessions.$inferInsert;

// Time tracking pauses - stores pause/resume history for sessions
export const timeTrackingPauses = sqliteTable('time_tracking_pauses', {
  id: text('id').primaryKey(), // nanoid
  sessionId: text('session_id').notNull(), // FK to time_tracking_sessions
  pausedAt: integer('paused_at', { mode: 'timestamp' }).notNull(),
  resumedAt: integer('resumed_at', { mode: 'timestamp' }), // null if still paused
});

export type TimeTrackingPause = typeof timeTrackingPauses.$inferSelect;
export type NewTimeTrackingPause = typeof timeTrackingPauses.$inferInsert;
