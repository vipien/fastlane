// Source types
export type SourceType = 'google_calendar' | 'outlook_calendar' | 'trello' | 'slack' | 'jira' | 'app';

// Source instance configuration (client-safe, no credentials)
export interface SourceConfig {
  id: string;
  sourceType: SourceType;
  displayName: string;
  color: string;
  enabled: boolean;
  sortOrder: number;
  createdAt?: Date;
  updatedAt?: Date;
}

// Credential types (server-side only, never sent to client)
export interface GoogleCalendarCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  calendarId?: string; // defaults to 'primary'
}

export interface TrelloCredentials {
  apiKey: string;
  token: string;
  boardIds?: string[]; // optional filter to specific boards
}

export interface SlackCredentials {
  token: string;
  workspaceId?: string;
}

export interface JiraCredentials {
  // OAuth 2.0 credentials
  accessToken?: string;
  refreshToken?: string;
  cloudId?: string;
  tokenExpiresAt?: number; // Unix timestamp

  // Basic Auth credentials (legacy)
  instanceUrl?: string; // e.g., "https://company.atlassian.net"
  email?: string;
  apiToken?: string;

  // Common
  projectKeys?: string[]; // optional filter to specific projects
  authType: 'oauth' | 'basic';

  // Transition configuration
  doneStatusNames?: string[]; // Statuses that count as "done" for strikethrough (default: ["Done"])
}

export interface OutlookCalendarCredentials {
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: number; // Unix timestamp in milliseconds
  calendarId?: string; // Optional: specific calendar ID, defaults to primary
  userEmail?: string; // For display purposes
}

export type SourceCredentials =
  | { type: 'google_calendar'; credentials: GoogleCalendarCredentials }
  | { type: 'outlook_calendar'; credentials: OutlookCalendarCredentials }
  | { type: 'trello'; credentials: TrelloCredentials }
  | { type: 'slack'; credentials: SlackCredentials }
  | { type: 'jira'; credentials: JiraCredentials };

// Metadata types
export interface TrelloMetadata {
  type: 'trello';
  boardName: string;
  listName: string;
  labels: Array<{ name: string; color: string }>;
  isComplete: boolean;
}

export interface GoogleCalendarMetadata {
  type: 'google_calendar';
  calendarName: string;
  location?: string;
  attendees?: string[];
  conferenceLink?: string;
}

export interface OutlookCalendarMetadata {
  type: 'outlook_calendar';
  calendarName: string;
  location?: string;
  attendees?: string[];
  conferenceLink?: string; // Teams meeting link
}

export interface SlackMetadata {
  type: 'slack';
  channelId?: string;
  channelName?: string;
  messageTs?: string;
  savedFrom: 'message' | 'file' | 'link';
  messagePreview?: string;
  savedAt: string;
  isComplete?: boolean;
}

export interface JiraMetadata {
  type: 'jira';
  projectKey: string;
  projectName: string;
  issueKey: string;
  issueType: string;
  status: string;
  statusCategory: 'todo' | 'in_progress' | 'done';
  assignee?: string;
  priority?: string;
  labels?: string[];
  isComplete: boolean;
}

export interface AppMetadata {
  type: 'app';
  state?: 'unscheduled' | 'next' | 'scheduled';
  scheduledDate?: string;
  scheduledTime?: string;
  isComplete: boolean;
  completedAt?: string;
  isRecurring?: boolean;
  rrule?: string;
  parentTaskId?: string; // For recurring task occurrences
  createdAt: string;
  updatedAt?: string;
  // Multi-agent fields (MVP v3)
  agentId?: string | null;
  startedAt?: string;
  failedAt?: string;
  lastError?: string;
}

// JIRA transition type for status dropdown
export interface JiraTransition {
  id: string;
  name: string;
  toStatus: string;
  toCategory: string;
  toCategoryName: string;
}

export type EventMetadata = TrelloMetadata | GoogleCalendarMetadata | OutlookCalendarMetadata | SlackMetadata | JiraMetadata | AppMetadata;

// Calendar item
export interface UnifiedCalendarItem {
  id: string; // Format: "instanceId:itemId"
  sourceInstanceId: string; // References source_configs.id
  sourceType: SourceType;
  title: string;
  description?: string;
  start: string;
  end?: string;
  isAllDay: boolean;
  color: string;
  sourceUrl: string;
  metadata: EventMetadata;
  isComplete?: boolean; // Top-level completion status (also in metadata for some types)
}

// Default colors for source types (used when creating new sources)
export const DEFAULT_SOURCE_COLORS: Record<SourceType, string> = {
  google_calendar: '#10b981', // green
  outlook_calendar: '#0078d4', // Microsoft blue
  trello: '#3b82f6', // blue
  slack: '#8b5cf6', // purple
  jira: '#0052CC', // jira blue
  app: '#22c55e', // green-500
};

// Labels for source types
export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  google_calendar: 'Google Calendar',
  outlook_calendar: 'Outlook Calendar',
  trello: 'Trello',
  slack: 'Slack',
  jira: 'Jira',
  app: 'Mis Tareas',
};

// Icons for source types (lucide icon names)
export const SOURCE_TYPE_ICONS: Record<SourceType, string> = {
  google_calendar: 'Calendar',
  outlook_calendar: 'CalendarDays',
  trello: 'Trello',
  slack: 'MessageSquare',
  jira: 'Bug',
  app: 'ListTodo',
};

// ============================================
// Priority System Types
// ============================================

// Fibonacci scale values for scoring
export const FIBONACCI_SCORES = [1, 2, 3, 5, 8] as const;
export type FibonacciScore = typeof FIBONACCI_SCORES[number];

// Eisenhower Matrix quadrants
export type EisenhowerQuadrant =
  | 'do-first'    // urgent + important
  | 'schedule'    // not urgent + important
  | 'delegate'    // urgent + not important
  | 'eliminate';  // not urgent + not important

// Priority data structure
export interface ItemPriorityData {
  itemId: string;

  // Eisenhower Matrix
  isUrgent?: boolean;
  isImportant?: boolean;
  eisenhowerQuadrant?: EisenhowerQuadrant;

  // Custom Score (Fibonacci scale)
  impactScore?: FibonacciScore;
  urgencyScore?: FibonacciScore;
  effortScore?: FibonacciScore;
  computedScore?: number; // impact*3 + urgency*2 - effort*1
}

// Eisenhower quadrant configuration
export const EISENHOWER_QUADRANTS: Record<EisenhowerQuadrant, { label: string; labelEs: string; color: string }> = {
  'do-first': { label: 'Do First', labelEs: 'Hacer primero', color: '#ef4444' },   // red
  'schedule': { label: 'Schedule', labelEs: 'Agendar', color: '#3b82f6' },         // blue
  'delegate': { label: 'Delegate', labelEs: 'Delegar', color: '#f59e0b' },         // amber
  'eliminate': { label: 'Eliminate', labelEs: 'Eliminar', color: '#6b7280' },      // gray
};

// Helper to compute priority score
export function computePriorityScore(
  impact?: FibonacciScore,
  urgency?: FibonacciScore,
  effort?: FibonacciScore
): number | undefined {
  if (impact === undefined || urgency === undefined || effort === undefined) {
    return undefined;
  }
  return impact * 3 + urgency * 2 - effort * 1;
}

// Helper to derive Eisenhower quadrant from urgent/important flags
export function getEisenhowerQuadrant(
  isUrgent?: boolean,
  isImportant?: boolean
): EisenhowerQuadrant | undefined {
  if (isUrgent === undefined && isImportant === undefined) {
    return undefined;
  }
  if (isUrgent && isImportant) return 'do-first';
  if (!isUrgent && isImportant) return 'schedule';
  if (isUrgent && !isImportant) return 'delegate';
  return 'eliminate';
}
