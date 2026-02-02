import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import * as schema from './schema';
import path from 'path';

const dbPath = path.join(process.cwd(), 'productivity.db');
const sqlite = new Database(dbPath);
export const db = drizzle(sqlite, { schema });

// Helper function to safely add a column if it doesn't exist
function addColumnIfNotExists(table: string, column: string, type: string) {
  try {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  } catch {
    // Column already exists, ignore
  }
}

// Helper to check if table exists
function tableExists(name: string): boolean {
  const result = sqlite.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(name);
  return !!result;
}

// ============================================
// MIGRATIONS
// ============================================

// Migration: Rename native_tasks -> tasks (if needed)
if (tableExists('native_tasks') && !tableExists('tasks')) {
  sqlite.exec(`ALTER TABLE native_tasks RENAME TO tasks`);
  // Update state values: 'unscheduled' -> 'backlog', 'next' -> 'backlog'
  sqlite.exec(`UPDATE tasks SET state = 'backlog' WHERE state IN ('unscheduled', 'next')`);
  // Update source values: 'native' -> 'app'
  sqlite.exec(`UPDATE tasks SET source = 'app' WHERE source = 'native'`);
}

// Add new columns to tasks table
if (tableExists('tasks')) {
  addColumnIfNotExists('tasks', 'source_id', 'TEXT');
  addColumnIfNotExists('tasks', 'source_instance_id', 'TEXT');
  addColumnIfNotExists('tasks', 'task_type', "TEXT DEFAULT 'task'");
  addColumnIfNotExists('tasks', 'order_index', 'INTEGER');
  addColumnIfNotExists('tasks', 'in_progress', 'INTEGER DEFAULT 0');

  // Backfill task_type for existing rows
  try {
    sqlite.exec(`UPDATE tasks SET task_type = 'event' WHERE task_type IS NULL AND (scheduled_date IS NOT NULL OR state = 'scheduled' OR is_recurring = 1)`);
    sqlite.exec(`UPDATE tasks SET task_type = 'task' WHERE task_type IS NULL`);
  } catch {}
}

// Drop unused tables
try { sqlite.exec(`DROP TABLE IF EXISTS next_items`); } catch {}
try { sqlite.exec(`DROP TABLE IF EXISTS slack_item_dates`); } catch {}
try { sqlite.exec(`DROP TABLE IF EXISTS scheduled_items`); } catch {}

// ============================================
// TABLE DEFINITIONS
// ============================================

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
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    source TEXT NOT NULL DEFAULT 'app',
    source_id TEXT,
    source_instance_id TEXT,
    task_type TEXT DEFAULT 'task' NOT NULL,
    state TEXT DEFAULT 'backlog' NOT NULL,
    is_complete INTEGER DEFAULT 0,
    completed_at INTEGER,
    agent_id TEXT,
    order_index INTEGER,
    started_at INTEGER,
    failed_at INTEGER,
    last_error TEXT,
    in_progress INTEGER DEFAULT 0,
    scheduled_date TEXT,
    scheduled_time TEXT,
    rrule TEXT,
    is_recurring INTEGER DEFAULT 0,
    created_at INTEGER,
    updated_at INTEGER
  )
`);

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

// scheduled_items table removed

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

// Indexes
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_task_logs_task_id ON task_logs(task_id)`); } catch {}
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_task_logs_at ON task_logs(at DESC)`); } catch {}
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_state ON tasks(state)`); } catch {}
try { sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_agent_id ON tasks(agent_id)`); } catch {}
