ALTER TABLE `session_exercises` ADD `warmup_sets` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `warmup` integer DEFAULT 0 NOT NULL;