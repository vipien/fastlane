-- Kanban boards (MVP)

-- 1) Add source to native_tasks
ALTER TABLE native_tasks ADD COLUMN source TEXT NOT NULL DEFAULT 'native';

-- 2) Create boards
CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  lead_agent_id TEXT,
  created_at INTEGER
);

-- 3) Create board columns
CREATE TABLE IF NOT EXISTS columns (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL,
  name TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  color TEXT,
  wip_limit INTEGER,
  agent_ids TEXT,
  created_at INTEGER,
  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
);

-- 4) Create board cards
CREATE TABLE IF NOT EXISTS board_cards (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  column_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  assignee_agent_id TEXT,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (task_id) REFERENCES native_tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES columns(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_board_cards_board_column_position ON board_cards(board_id, column_id, position);
CREATE INDEX IF NOT EXISTS idx_columns_board_order ON columns(board_id, "order");

-- 5) Migrate existing native_tasks with state='next' into default board/column
INSERT INTO boards (id, name, description, lead_agent_id, created_at)
SELECT 'board_development', 'Development', 'Migrated from Next', NULL, strftime('%s','now')
WHERE NOT EXISTS (SELECT 1 FROM boards WHERE id='board_development');

INSERT INTO columns (id, board_id, name, "order", color, wip_limit, agent_ids, created_at)
SELECT 'col_todo', 'board_development', 'To Do', 0, NULL, NULL, NULL, strftime('%s','now')
WHERE NOT EXISTS (SELECT 1 FROM columns WHERE id='col_todo');

-- Create cards for tasks previously in Next
INSERT INTO board_cards (id, task_id, board_id, column_id, position, assignee_agent_id, created_at, updated_at)
SELECT
  'card_' || replace(id, ':', '_'),
  id,
  'board_development',
  'col_todo',
  0,
  agent_id,
  strftime('%s','now'),
  strftime('%s','now')
FROM native_tasks
WHERE state = 'next'
  AND NOT EXISTS (SELECT 1 FROM board_cards WHERE task_id = native_tasks.id);

-- Remove from Next surface
UPDATE native_tasks SET state='unscheduled' WHERE state='next';
