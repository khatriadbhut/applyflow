CREATE TABLE `deliveries` (
	`owner` text NOT NULL,
	`job_id` text NOT NULL,
	`status` text NOT NULL,
	`provider_id` text,
	`updated` text NOT NULL,
	PRIMARY KEY(`owner`, `job_id`)
);
--> statement-breakpoint
CREATE TABLE `records` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`data` text NOT NULL,
	`updated` text NOT NULL,
	PRIMARY KEY(`owner`, `kind`, `id`)
);
