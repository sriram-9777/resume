ALTER TABLE `users` ADD `account_type` text DEFAULT 'Recruiter' NOT NULL;
--> statement-breakpoint
CREATE TABLE `candidate_portal_profiles` (`user_id` text PRIMARY KEY NOT NULL,`headline` text DEFAULT '' NOT NULL,`phone` text DEFAULT '' NOT NULL,`location` text DEFAULT '' NOT NULL,`summary` text DEFAULT '' NOT NULL,`skills` text DEFAULT '[]' NOT NULL,`education` text DEFAULT '[]' NOT NULL,`experience` text DEFAULT '[]' NOT NULL,`certifications` text DEFAULT '[]' NOT NULL,`projects` text DEFAULT '[]' NOT NULL,`profile_completion` integer DEFAULT 0 NOT NULL,`created_at` text NOT NULL,`updated_at` text NOT NULL,FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade);
--> statement-breakpoint
ALTER TABLE `applications` ADD `candidate_user_id` text REFERENCES users(id) ON DELETE set null;
--> statement-breakpoint
CREATE INDEX `applications_candidate_user_idx` ON `applications` (`candidate_user_id`,`updated_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `applications_candidate_job_unique` ON `applications` (`workspace_id`,`candidate_user_id`,`job_id`) WHERE candidate_user_id IS NOT NULL;
