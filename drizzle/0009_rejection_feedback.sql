ALTER TABLE `applications` ADD `rejection_reasons` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE `applications` ADD `rejection_feedback` text;
--> statement-breakpoint
ALTER TABLE `applications` ADD `feedback_generated_at` text;
