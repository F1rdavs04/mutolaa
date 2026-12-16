CREATE TABLE `study_records` (
	`learner_id` integer NOT NULL,
	`collection` text NOT NULL,
	`resource_key` text NOT NULL,
	`value` text,
	`revision` integer NOT NULL,
	PRIMARY KEY(`learner_id`, `collection`, `resource_key`),
	FOREIGN KEY (`learner_id`) REFERENCES `learners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `writing_editions` (
	`learner_id` integer NOT NULL,
	`id` text NOT NULL,
	`edition` integer NOT NULL,
	`task` integer NOT NULL,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`body` text NOT NULL,
	`words` integer NOT NULL,
	`notes` text NOT NULL,
	`marks` text NOT NULL,
	`image_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`learner_id`, `id`, `edition`),
	FOREIGN KEY (`learner_id`) REFERENCES `learners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `writing_entries` ADD `edition` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `writing_entries` ADD `notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `writing_entries` ADD `marks` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `writing_entries` ADD `image_id` text DEFAULT '' NOT NULL;