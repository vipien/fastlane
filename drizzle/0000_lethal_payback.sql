CREATE TABLE `item_priorities` (
	`item_id` text PRIMARY KEY NOT NULL,
	`is_urgent` integer,
	`is_important` integer,
	`impact_score` integer,
	`urgency_score` integer,
	`effort_score` integer,
	`computed_score` integer,
	`source_instance_id` text NOT NULL,
	`source_type` text NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `native_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`is_complete` integer DEFAULT false,
	`completed_at` integer,
	`state` text DEFAULT 'unscheduled' NOT NULL,
	`scheduled_date` text,
	`scheduled_time` text,
	`rrule` text,
	`is_recurring` integer DEFAULT false,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `next_items` (
	`item_id` text PRIMARY KEY NOT NULL,
	`source_instance_id` text,
	`source_type` text,
	`title` text,
	`description` text,
	`color` text,
	`source_url` text,
	`metadata` text,
	`is_complete` integer DEFAULT false,
	`completed_at` integer,
	`added_at` integer
);
--> statement-breakpoint
CREATE TABLE `recurring_task_exceptions` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_task_id` text NOT NULL,
	`original_date` text NOT NULL,
	`exception_type` text NOT NULL,
	`completed_at` integer,
	`modified_title` text,
	`modified_description` text,
	`modified_date` text,
	`modified_time` text,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `scheduled_items` (
	`item_id` text PRIMARY KEY NOT NULL,
	`scheduled_date` text NOT NULL,
	`scheduled_time` text,
	`source_instance_id` text,
	`source_type` text,
	`title` text,
	`description` text,
	`color` text,
	`source_url` text,
	`metadata` text,
	`is_complete` integer DEFAULT false,
	`completed_at` integer,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `slack_item_dates` (
	`slack_item_id` text PRIMARY KEY NOT NULL,
	`assigned_date` text NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `source_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`source_type` text NOT NULL,
	`display_name` text NOT NULL,
	`color` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`credentials_encrypted` text NOT NULL,
	`credentials_iv` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `time_tracking_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`title` text NOT NULL,
	`color` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`duration_seconds` integer,
	`is_active` integer DEFAULT true NOT NULL
);
