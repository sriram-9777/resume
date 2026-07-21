CREATE TABLE `resume_improvements` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`candidate_user_id` text NOT NULL,`application_id` integer NOT NULL,`provider` text DEFAULT 'gemini' NOT NULL,`model` text NOT NULL,`result` text NOT NULL,`improved_resume_text` text NOT NULL,`created_at` text NOT NULL,FOREIGN KEY (`candidate_user_id`) REFERENCES `users`(`id`) ON DELETE cascade,FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade);
--> statement-breakpoint
CREATE TABLE `ai_conversations` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`user_id` text NOT NULL,`workspace_id` text,`audience` text NOT NULL,`message` text NOT NULL,`response` text NOT NULL,`model` text NOT NULL,`created_at` text NOT NULL,FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade,FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE cascade);
--> statement-breakpoint
CREATE INDEX `resume_improvements_candidate_idx` ON `resume_improvements` (`candidate_user_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `ai_conversations_user_idx` ON `ai_conversations` (`user_id`,`audience`,`created_at`);
