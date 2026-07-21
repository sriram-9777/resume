CREATE TABLE `notifications` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,`user_id` text NOT NULL,`application_id` integer,`type` text NOT NULL,`title` text NOT NULL,`message` text NOT NULL,`email_status` text DEFAULT 'Not configured' NOT NULL,`read_at` text,`created_at` text NOT NULL,FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade,FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade);
--> statement-breakpoint
CREATE INDEX `notifications_user_idx` ON `notifications` (`user_id`,`read_at`,`created_at`);
