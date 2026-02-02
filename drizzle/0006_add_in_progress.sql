-- Add inProgress field to tasks table
ALTER TABLE `tasks` ADD COLUMN `in_progress` integer DEFAULT 0;
