CREATE TABLE `speaking_recordings` (
	`learner_id` integer NOT NULL,
	`question` text NOT NULL,
	`clip_id` text NOT NULL,
	`edition` integer NOT NULL,
	`replaces` text DEFAULT '' NOT NULL,
	`duration_ms` integer NOT NULL,
	`created_at` integer NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`learner_id`, `question`, `clip_id`),
	FOREIGN KEY (`learner_id`) REFERENCES `learners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `speaking_by_question` ON `speaking_recordings` (`learner_id`,`active`,`question`,`edition`);