ALTER TABLE `native_tasks` ADD `agent_id` text;--> statement-breakpoint
ALTER TABLE `native_tasks` ADD `started_at` integer;--> statement-breakpoint
ALTER TABLE `native_tasks` ADD `failed_at` integer;--> statement-breakpoint
ALTER TABLE `native_tasks` ADD `last_error` text;