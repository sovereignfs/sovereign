CREATE TABLE `direct_sessions` (
	`session_id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`scopes` text NOT NULL,
	`opened_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `direct_sessions_client_idx` ON `direct_sessions` (`client_id`);--> statement-breakpoint
CREATE TABLE `direct_sign_ins` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`two_factor` text NOT NULL,
	`request` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `direct_sign_ins_expires_idx` ON `direct_sign_ins` (`expires_at`);