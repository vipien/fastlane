CREATE TABLE `task_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`type` text NOT NULL,
	`agent` text,
	`at` integer,
	`message` text,
	`payload` text DEFAULT '{}'
);
--> statement-breakpoint
CREATE TABLE `time_tracking_pauses` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`paused_at` integer NOT NULL,
	`resumed_at` integer
);
--> statement-breakpoint
ALTER TABLE `time_tracking_sessions` ADD `is_paused` integer DEFAULT false NOT NULL;