CREATE TABLE `candidate_profiles` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`workspace_id` text NOT NULL,`user_id` text,`legacy_candidate_id` integer UNIQUE,`name` text NOT NULL,`email` text NOT NULL,`phone` text DEFAULT '' NOT NULL,`location` text DEFAULT '' NOT NULL,`headline` text DEFAULT '' NOT NULL,`summary` text DEFAULT '' NOT NULL,`experience_months` integer DEFAULT 0 NOT NULL,`skills` text DEFAULT '[]' NOT NULL,`education` text DEFAULT '[]' NOT NULL,`certifications` text DEFAULT '[]' NOT NULL,`projects` text DEFAULT '[]' NOT NULL,`created_at` text NOT NULL,`updated_at` text NOT NULL,FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade,FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null);
--> statement-breakpoint
CREATE TABLE `applications` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`workspace_id` text NOT NULL,`candidate_profile_id` integer NOT NULL,`job_id` integer,`legacy_candidate_id` integer UNIQUE,`status` text DEFAULT 'Applied' NOT NULL,`score` integer DEFAULT 0 NOT NULL,`source` text DEFAULT 'Recruiter' NOT NULL,`applied_at` text NOT NULL,`updated_at` text NOT NULL,FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade,FOREIGN KEY (`candidate_profile_id`) REFERENCES `candidate_profiles`(`id`) ON DELETE cascade,FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE set null,FOREIGN KEY (`legacy_candidate_id`) REFERENCES `candidates`(`id`) ON DELETE cascade);
--> statement-breakpoint
CREATE TABLE `application_status_history` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`workspace_id` text NOT NULL,`application_id` integer NOT NULL,`from_status` text,`to_status` text NOT NULL,`reason` text DEFAULT '' NOT NULL,`changed_by` text,`created_at` text NOT NULL,FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade,FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade,FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null);
--> statement-breakpoint
CREATE TABLE `candidate_notes` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`workspace_id` text NOT NULL,`application_id` integer NOT NULL,`author_user_id` text NOT NULL,`body` text NOT NULL,`created_at` text NOT NULL,`updated_at` text NOT NULL,FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade,FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade,FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE cascade);
--> statement-breakpoint
CREATE TABLE `workspace_data_migrations` (`workspace_id` text NOT NULL,`migration_key` text NOT NULL,`completed_at` text NOT NULL,PRIMARY KEY(`workspace_id`,`migration_key`),FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade);
--> statement-breakpoint
ALTER TABLE `interviews` ADD `application_id` integer REFERENCES applications(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `ai_analyses` ADD `application_id` integer REFERENCES applications(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `resumes` ADD `candidate_profile_id` integer REFERENCES candidate_profiles(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `resumes` ADD `application_id` integer REFERENCES applications(id) ON DELETE cascade;
--> statement-breakpoint
CREATE INDEX `candidate_profiles_workspace_email_idx` ON `candidate_profiles` (`workspace_id`,`email`);
--> statement-breakpoint
CREATE INDEX `applications_workspace_status_idx` ON `applications` (`workspace_id`,`status`,`updated_at`);
--> statement-breakpoint
CREATE INDEX `applications_workspace_job_idx` ON `applications` (`workspace_id`,`job_id`,`score`);
--> statement-breakpoint
CREATE INDEX `application_status_history_application_idx` ON `application_status_history` (`application_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `candidate_notes_application_idx` ON `candidate_notes` (`application_id`,`created_at`);
