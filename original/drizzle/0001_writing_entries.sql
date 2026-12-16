CREATE TABLE `writing_entries` (
	`learner_id` integer NOT NULL,
	`id` text NOT NULL,
	`task` integer NOT NULL,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`body` text NOT NULL,
	`words` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`learner_id`, `id`),
	FOREIGN KEY (`learner_id`) REFERENCES `learners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `writing_entries_by_task` ON `writing_entries` (`learner_id`,`task`,`updated_at`,`id`);