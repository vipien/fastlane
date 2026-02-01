import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import * as schema from './schema';
import path from 'path';

const dbPath = path.join(process.cwd(), 'productivity.db');
const sqlite = new Database(dbPath);
export const db = drizzle(sqlite, { schema });

// Initialize all tables
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS source_configs (
    id TEXT PRIMARY KEY NOT NULL,
    source_type TEXT NOT NULL,
    display_name TEXT NOT NULL,
    color TEXT NOT NULL,
    enabled INTEGER DEFAULT 1 NOT NULL,
    credentials_encrypted TEXT NOT NULL,
    credentials_iv TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0 NOT NULL,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS slack_item_dates (
    slack_item_id TEXT PRIMARY KEY,
    assigned_date TEXT NOT NULL,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS scheduled_items (
    item_id TEXT PRIMARY KEY NOT NULL,
    scheduled_date TEXT NOT NULL,
    scheduled_time TEXT,
    source_instance_id TEXT,
    source_type TEXT,
    title TEXT,
    description TEXT,
    color TEXT,
    source_url TEXT,
    metadata TEXT,
    is_complete INTEGER DEFAULT 0,
    completed_at INTEGER,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS next_items (
    item_id TEXT PRIMARY KEY NOT NULL,
    source_instance_id TEXT,
    source_type TEXT,
    title TEXT,
    description TEXT,
    color TEXT,
    source_url TEXT,
    metadata TEXT,
    is_complete INTEGER DEFAULT 0,
    completed_at INTEGER,
    added_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS native_tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    is_complete INTEGER DEFAULT 0,
    completed_at INTEGER,
    agent_id TEXT,
    started_at INTEGER,
    failed_at INTEGER,
    last_error TEXT,
    state TEXT DEFAULT 'unscheduled' NOT NULL,
    scheduled_date TEXT,
    scheduled_time TEXT,
    rrule TEXT,
    is_recurring INTEGER DEFAULT 0,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS recurring_task_exceptions (
    id TEXT PRIMARY KEY NOT NULL,
    parent_task_id TEXT NOT NULL,
    original_date TEXT NOT NULL,
    exception_type TEXT NOT NULL,
    completed_at INTEGER,
    modified_title TEXT,
    modified_description TEXT,
    modified_date TEXT,
    modified_time TEXT,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS time_tracking_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    item_id TEXT NOT NULL,
    title TEXT NOT NULL,
    color TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    duration_seconds INTEGER,
    is_active INTEGER DEFAULT 1 NOT NULL,
    is_paused INTEGER DEFAULT 0 NOT NULL
  )
`);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS time_tracking_pauses (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL,
    paused_at INTEGER NOT NULL,
    resumed_at INTEGER
  )
`);

// Task logs (multi-agent audit)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS task_logs (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    type TEXT NOT NULL,
    agent TEXT,
    at INTEGER,
    message TEXT,
    payload TEXT DEFAULT '{}'
  )
`);

// Indexes for task_logs
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_task_logs_task_id ON task_logs(task_id);`); } catch {}
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_task_logs_at ON task_logs(at DESC);`); } catch {}

// Helper function to safely add a column if it doesn't exist
function addColumnIfNotExists(table: string, column: string, type: string) {
  try {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  } catch (e) {
    // Column already exists, ignore the error
  }
}

// Migration: Add multi-agent columns to native_tasks
addColumnIfNotExists('native_tasks', 'agent_id', 'TEXT');
addColumnIfNotExists('native_tasks', 'started_at', 'INTEGER');
addColumnIfNotExists('native_tasks', 'failed_at', 'INTEGER');
addColumnIfNotExists('native_tasks', 'last_error', 'TEXT');

// Migration: Add metadata columns to scheduled_items for item preservation
addColumnIfNotExists('scheduled_items', 'source_instance_id', 'TEXT');
addColumnIfNotExists('scheduled_items', 'source_type', 'TEXT');
addColumnIfNotExists('scheduled_items', 'title', 'TEXT');
addColumnIfNotExists('scheduled_items', 'description', 'TEXT');
addColumnIfNotExists('scheduled_items', 'color', 'TEXT');
addColumnIfNotExists('scheduled_items', 'source_url', 'TEXT');
addColumnIfNotExists('scheduled_items', 'metadata', 'TEXT');
addColumnIfNotExists('scheduled_items', 'is_complete', 'INTEGER DEFAULT 0');
addColumnIfNotExists('scheduled_items', 'completed_at', 'INTEGER');

// Migration: Add metadata columns to next_items for item preservation
addColumnIfNotExists('next_items', 'source_instance_id', 'TEXT');
addColumnIfNotExists('next_items', 'source_type', 'TEXT');
addColumnIfNotExists('next_items', 'title', 'TEXT');
addColumnIfNotExists('next_items', 'description', 'TEXT');
addColumnIfNotExists('next_items', 'color', 'TEXT');
addColumnIfNotExists('next_items', 'source_url', 'TEXT');
addColumnIfNotExists('next_items', 'metadata', 'TEXT');
addColumnIfNotExists('next_items', 'is_complete', 'INTEGER DEFAULT 0');
addColumnIfNotExists('next_items', 'completed_at', 'INTEGER');

// Migration: Create item_priorities table for priority data
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS item_priorities (
    item_id TEXT PRIMARY KEY,
    is_urgent INTEGER,
    is_important INTEGER,
    impact_score INTEGER,
    urgency_score INTEGER,
    effort_score INTEGER,
    computed_score INTEGER,
    source_instance_id TEXT NOT NULL,
    source_type TEXT NOT NULL,
    created_at INTEGER,
    updated_at INTEGER
  )
`);
