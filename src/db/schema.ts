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

// slack_item_dates removed

// scheduled_items removed - tasks table handles scheduling directly

// next_items removed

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

// Tasks - all tasks (created in app or imported from external sources)
export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  
  // Source tracking
  source: text('source').notNull().default('app'), // 'app' | 'trello' | 'slack' | 'jira' | 'gcal'
  sourceId: text('source_id'), // External item ID (e.g., Trello card ID)
  sourceInstanceId: text('source_instance_id'), // Which account/board (e.g., "trello_abc123")
  
  // Task type: task (no date) | event (with date)
  taskType: text('task_type').notNull().default('task'), // 'task' | 'event'

  // State: backlog (unassigned), assigned (to agent), in_progress (working), scheduled (on calendar), completed
  state: text('state').notNull().default('backlog'), // 'backlog' | 'assigned' | 'in_progress' | 'scheduled' | 'completed'
  isComplete: integer('is_complete', { mode: 'boolean' }).default(false),
  completedAt: integer('completed_at', { mode: 'timestamp' }),

  // Agent assignment
  agentId: text('agent_id'),
  orderIndex: integer('order_index'),
  startedAt: integer('started_at', { mode: 'timestamp' }),
  failedAt: integer('failed_at', { mode: 'timestamp' }),
  lastError: text('last_error'),
  inProgress: integer('in_progress', { mode: 'boolean' }).default(false),

  // Scheduling
  scheduledDate: text('scheduled_date'),
  scheduledTime: text('scheduled_time'),
  
  // Recurring
  rrule: text('rrule'),
  isRecurring: integer('is_recurring', { mode: 'boolean' }).default(false),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;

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

// Kanban boards removed
