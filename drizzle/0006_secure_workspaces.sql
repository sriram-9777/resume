CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `workspace_members` (
	`workspace_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'Owner' NOT NULL,
	`status` text DEFAULT 'Active' NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`workspace_id`, `user_id`),
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `jobs` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `candidates` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `interviews` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `ai_analyses` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `resumes` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE `audit_logs` ADD `workspace_id` text REFERENCES workspaces(id) ON DELETE cascade;
--> statement-breakpoint
CREATE INDEX `workspace_members_user_idx` ON `workspace_members` (`user_id`,`status`);
--> statement-breakpoint
CREATE INDEX `jobs_workspace_created_idx` ON `jobs` (`workspace_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `candidates_workspace_score_idx` ON `candidates` (`workspace_id`,`score`,`created_at`);
--> statement-breakpoint
CREATE INDEX `candidates_workspace_stage_idx` ON `candidates` (`workspace_id`,`stage`);
--> statement-breakpoint
CREATE INDEX `interviews_workspace_scheduled_idx` ON `interviews` (`workspace_id`,`scheduled_at`);
--> statement-breakpoint
CREATE INDEX `ai_analyses_workspace_candidate_idx` ON `ai_analyses` (`workspace_id`,`candidate_id`);
--> statement-breakpoint
CREATE INDEX `resumes_workspace_candidate_idx` ON `resumes` (`workspace_id`,`candidate_id`);
--> statement-breakpoint
CREATE INDEX `audit_logs_workspace_created_idx` ON `audit_logs` (`workspace_id`,`created_at`);
